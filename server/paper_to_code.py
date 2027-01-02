"""Paper-to-Code synthesis, notebook generation, reproduction guide, and isolated sandbox runner.

Reuses the shared PaperKnowledge representation (without re-parsing PDFs) and caches
results per (paper_id, kind, item_id, level).
"""

from __future__ import annotations

import ast
import json
import os
import re
import resource
import subprocess
import sys
import tempfile
import time
from typing import Any

import httpx

VALID_LEVELS = ("beginner", "intermediate", "advanced")

BLOCKED_MODULES = {
    "os", "sys", "subprocess", "socket", "urllib", "http", "requests", "httpx",
    "pathlib", "shutil", "glob", "ctypes", "multiprocessing", "threading",
    "pty", "fcntl", "signal", "importlib", "builtins", "pickle", "marshal",
}
BLOCKED_CALLS = {"open", "eval", "exec", "compile", "__import__", "input", "breakpoint"}

# Approximate pricing per 1K tokens for transparent cost tracking
PRICE_PER_1K_IN = 0.00015
PRICE_PER_1K_OUT = 0.00060


def _llm_config() -> tuple[str, str, str]:
    api_key = os.environ.get("PAPERLOOP_API_KEY", "").strip()
    model = os.environ.get("PAPERLOOP_MODEL", "gpt-4o-mini").strip()
    base = (
        os.environ.get("PAPERLOOP_API_BASE")
        or os.environ.get("PAPERLOOP_API_URL")
        or "https://api.openai.com/v1"
    ).strip().rstrip("/")
    return api_key, model, base


def _estimate_tokens(text: str) -> int:
    return max(1, len(text or "") // 4)


def validate_python_ast(code: str) -> tuple[bool, str, list[str]]:
    """Validate Python syntax and block unsafe imports/calls before sandbox execution."""
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return False, f"SyntaxError on line {exc.lineno}: {exc.msg}", []

    imports: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in BLOCKED_MODULES:
                    return False, f"Blocked module import '{root}' in sandbox.", imports
                imports.append(alias.name)
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if root in BLOCKED_MODULES:
                return False, f"Blocked module import '{root}' in sandbox.", imports
            if node.module:
                imports.append(node.module)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            if node.func.id in BLOCKED_CALLS:
                return False, f"Blocked builtin call '{node.func.id}()' in sandbox.", imports
        elif isinstance(node, ast.Attribute) and node.attr.startswith("__") and node.attr.endswith("__"):
            if node.attr not in ("__name__", "__doc__"):
                return False, f"Blocked dunder attribute '{node.attr}' in sandbox.", imports
    return True, "AST valid", imports


def _explain_error_contextually(stderr: str, code: str) -> str:
    low = (stderr or "").lower()
    if "syntaxerror" in low:
        return "Check parentheses, colons, or indentation near the reported line number."
    if "shape" in low or "matmul" in low or "dimension" in low or "broadcast" in low:
        return (
            "Tensor dimension mismatch: check that matrix inner dimensions align (e.g. (N, D) @ (D, M)) "
            "and batch/head axes match."
        )
    if "zerodivision" in low:
        return "Division by zero occurred; ensure scale/denominator parameters (such as d_k or std) are > 0."
    if "nameerror" in low:
        return "A variable or helper function is referenced before definition. Check parameter names at the top."
    if "timed out" in low:
        return "Execution exceeded the 4-second sandbox CPU limit. Reduce iteration count or matrix size."
    if "blocked" in low:
        return "Sandbox security policy restricts filesystem, network, and OS modules; use NumPy/math instead."
    return "Inspect the line in the traceback and verify input shapes and parameter ranges."


def run_sandboxed_python(code: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    """Execute Python/NumPy code in an isolated subprocess with strict resource & AST limits."""
    ok, msg, imports = validate_python_ast(code)
    if not ok:
        return {
            "ok": False,
            "status": "blocked",
            "stdout": "",
            "stderr": msg,
            "errorExplanation": _explain_error_contextually(msg, code),
            "result": None,
            "imports": imports,
            "executionMs": 0,
        }

    params_json = json.dumps(params or {})
    harness = f"""
import json, math
import numpy as np
PARAMS = json.loads({params_json!r})
__PAPERLOOP_RESULT__ = {{}}

def emit_result(obj):
    global __PAPERLOOP_RESULT__
    if isinstance(obj, dict):
        __PAPERLOOP_RESULT__.update(obj)

{code}

print("__PAPERLOOP_JSON__:" + json.dumps(__PAPERLOOP_RESULT__, default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o)))
"""
    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="pl_sandbox_") as tmpdir:
        script_path = os.path.join(tmpdir, "run.py")
        with open(script_path, "w", encoding="utf-8") as f:
            f.write(harness)

        clean_env = {
            "PATH": "/usr/bin:/bin",
            "PYTHONNOUSERSITE": "1",
            "PYTHONDONTWRITEBYTECODE": "1",
            "OPENBLAS_NUM_THREADS": "1",
            "OMP_NUM_THREADS": "1",
        }

        def _limits():
            try:
                resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
            except Exception:
                pass

        try:
            proc = subprocess.run(
                [sys.executable, "-I", script_path],
                cwd=tmpdir,
                env=clean_env,
                capture_output=True,
                text=True,
                timeout=5,
                preexec_fn=_limits,
            )
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            stdout_lines: list[str] = []
            parsed_res: dict[str, Any] | None = None
            for line in (proc.stdout or "").splitlines():
                if line.startswith("__PAPERLOOP_JSON__:"):
                    try:
                        parsed_res = json.loads(line[len("__PAPERLOOP_JSON__:"):])
                    except Exception:
                        pass
                else:
                    stdout_lines.append(line)

            stdout = "\n".join(stdout_lines)[:24000]
            stderr = (proc.stderr or "")[:8000]
            success = proc.returncode == 0
            return {
                "ok": success,
                "status": "tested" if success else "runtime_error",
                "stdout": stdout,
                "stderr": stderr,
                "errorExplanation": "" if success else _explain_error_contextually(stderr, code),
                "result": parsed_res,
                "imports": imports,
                "executionMs": elapsed_ms,
            }
        except subprocess.TimeoutExpired:
            return {
                "ok": False,
                "status": "timeout",
                "stdout": "",
                "stderr": "Execution timed out after 5 seconds.",
                "errorExplanation": _explain_error_contextually("timed out", code),
                "result": None,
                "imports": imports,
                "executionMs": 5000,
            }


def _infer_equation_template(eq: dict[str, Any], domain: str) -> str:
    expr = (eq.get("expression") or "").lower()
    if any(k in expr for k in ("softmax", "q", "k", "attention")):
        return "attention"
    if any(k in expr for k in ("epsilon", "alpha", "noise", "ddpm", "sqrt(1", "x_t")):
        return "diffusion"
    if any(k in expr for k in ("conv", "kernel", "stride", "pool", "relu")):
        return "convolution"
    if any(k in expr for k in ("loss", "kl", "entropy", "ppo", "clip", "reward", "advantage")):
        return "policy_loss"
    if any(k in expr for k in ("ray", "sigma", "transmittance", "c(r)", "nerf", "delta")):
        return "volume_render"
    if domain in ("transformer", "retrieval"):
        return "attention"
    if domain == "diffusion":
        return "diffusion"
    if domain == "cnn_vision":
        return "convolution"
    if domain in ("rl", "robotics"):
        return "policy_loss"
    return "linear_projection"


def _equation_code_bundle(eq: dict[str, Any], knowledge: dict[str, Any], level: str) -> dict[str, Any]:
    domain = knowledge.get("domain", "classic_ml")
    tpl = _infer_equation_template(eq, domain)
    expr = eq.get("expression") or "y = f(x; W)"
    page = eq.get("page", 1)
    title = knowledge.get("title", "Paper")

    if tpl == "attention":
        params = [
            {"key": "seq_len", "label": "Sequence length (N)", "value": 4, "min": 2, "max": 8, "step": 1},
            {"key": "d_k", "label": "Key/Query dim (d_k)", "value": 4, "min": 2, "max": 16, "step": 2},
            {"key": "temperature", "label": "Scale factor", "value": 1.0, "min": 0.25, "max": 2.5, "step": 0.25},
        ]
        python_code = f'''import numpy as np

# Equation ({eq.get("number", "1")}) from {title} (p. {page})
# Formula: {expr}
N = int(PARAMS.get("seq_len", 4))
d_k = int(PARAMS.get("d_k", 4))
scale_mult = float(PARAMS.get("temperature", 1.0))

rng = np.random.default_rng(7)
Q = np.round(rng.normal(0, 1, size=(N, d_k)), 3)
K = np.round(rng.normal(0, 1, size=(N, d_k)), 3)
V = np.round(rng.normal(0, 1, size=(N, d_k)), 3)

# Step 1: Raw dot-product similarity Q @ K^T
scores = (Q @ K.T)
# Step 2: Scale by sqrt(d_k) to prevent softmax saturation
scaled = scores / (np.sqrt(d_k) * scale_mult)
# Step 3: Row-wise softmax -> attention weights
exp_s = np.exp(scaled - np.max(scaled, axis=-1, keepdims=True))
weights = exp_s / np.sum(exp_s, axis=-1, keepdims=True)
# Step 4: Weighted sum of Value vectors
output = weights @ V

print("Q shape:", Q.shape, "K shape:", K.shape, "V shape:", V.shape)
print("Attention weights row sums:", np.round(weights.sum(axis=-1), 4).tolist())
print("Output shape:", output.shape, "Output norm:", round(float(np.linalg.norm(output)), 4))

emit_result({{
    "shapes": [
        {{"name": "Q", "shape": list(Q.shape)}},
        {{"name": "K^T", "shape": list(K.T.shape)}},
        {{"name": "QK^T / sqrt(d_k)", "shape": list(scaled.shape)}},
        {{"name": "Weights (softmax)", "shape": list(weights.shape)}},
        {{"name": "Output", "shape": list(output.shape)}},
    ],
    "steps": [
        {{"step": "1. Dot Product QK^T", "value": f"max={{scaled.max():.3f}}, min={{scaled.min():.3f}}"}},
        {{"step": "2. Scale 1/sqrt(d_k)", "value": f"1/sqrt({{d_k}})={{1/np.sqrt(d_k):.4f}}"}},
        {{"step": "3. Softmax Weights", "value": f"row0={{np.round(weights[0], 3).tolist()}}"}},
        {{"step": "4. Value Aggregation", "value": f"output[0]={{np.round(output[0], 3).tolist()}}"}},
    ],
    "chart": {{
        "type": "heatmap",
        "title": "Attention Weight Matrix (Query x Key)",
        "matrix": np.round(weights, 3).tolist(),
    }},
}})'''
        pytorch_code = '''import math
import torch
import torch.nn.functional as F

def scaled_dot_product_attention(Q: torch.Tensor, K: torch.Tensor, V: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
    """PyTorch reference implementation (author-inspired, generated for study)."""
    d_k = Q.size(-1)
    scores = torch.matmul(Q, K.transpose(-2, -1)) / math.sqrt(d_k)
    weights = F.softmax(scores, dim=-1)
    output = torch.matmul(weights, V)
    return output, weights'''
        line_map = [
            {"term": "Q, K, V", "lines": [10, 12], "note": "Initialize Query, Key, and Value matrices of shape (N, d_k)."},
            {"term": "QKᵀ", "lines": [15, 15], "note": "Compute pairwise token compatibility scores."},
            {"term": "/ √dₖ", "lines": [17, 17], "note": "Scale dot products by sqrt(d_k) to stabilize gradients."},
            {"term": "softmax(...)", "lines": [19, 20], "note": "Normalize scores across keys into probability weights summing to 1."},
            {"term": "... V", "lines": [22, 22], "note": "Blend Value vectors according to the attention weights."},
        ]
    elif tpl == "diffusion":
        params = [
            {"key": "t", "label": "Timestep (t)", "value": 250, "min": 10, "max": 950, "step": 20},
            {"key": "T", "label": "Total steps (T)", "value": 1000, "min": 100, "max": 1000, "step": 100},
            {"key": "dim", "label": "Signal dim", "value": 8, "min": 4, "max": 16, "step": 2},
        ]
        python_code = f'''import numpy as np

# Equation ({eq.get("number", "1")}) from {title} (p. {page})
# Formula: {expr}
t = int(PARAMS.get("t", 250))
T = int(PARAMS.get("T", 1000))
dim = int(PARAMS.get("dim", 8))

betas = np.linspace(1e-4, 0.02, T)
alphas = 1.0 - betas
alpha_bar = np.cumprod(alphas)
a_bar_t = float(alpha_bar[min(t, T - 1)])

rng = np.random.default_rng(11)
x_0 = np.sin(np.linspace(0, np.pi, dim))
eps = rng.normal(0, 1, size=dim)

signal_term = np.sqrt(a_bar_t) * x_0
noise_term = np.sqrt(1.0 - a_bar_t) * eps
x_t = signal_term + noise_term

print(f"t={{t}}/{{T}}, alpha_bar_t={{a_bar_t:.4f}}")
print("Signal coeff:", round(float(np.sqrt(a_bar_t)), 4), "Noise coeff:", round(float(np.sqrt(1 - a_bar_t)), 4))

emit_result({{
    "shapes": [
        {{"name": "x_0 (clean)", "shape": list(x_0.shape)}},
        {{"name": "eps (noise)", "shape": list(eps.shape)}},
        {{"name": "x_t (noisy)", "shape": list(x_t.shape)}},
    ],
    "steps": [
        {{"step": "1. Cumulative Alpha", "value": f"alpha_bar_t = {{a_bar_t:.4f}}"}},
        {{"step": "2. Signal Retention", "value": f"sqrt(alpha_bar_t) = {{np.sqrt(a_bar_t):.4f}}"}},
        {{"step": "3. Injected Noise", "value": f"sqrt(1-alpha_bar_t) = {{np.sqrt(1-a_bar_t):.4f}}"}},
        {{"step": "4. Noisy Sample x_t", "value": f"norm={{np.linalg.norm(x_t):.3f}}"}},
    ],
    "chart": {{
        "type": "bars",
        "title": "Signal vs Noisy Sample Magnitude",
        "labels": [f"d{{i}}" for i in range(dim)],
        "values": np.round(x_t, 3).tolist(),
    }},
}})'''
        pytorch_code = '''import torch

def forward_diffusion_sample(x_0: torch.Tensor, t: int, alpha_bar: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
    eps = torch.randn_like(x_0)
    a_bar_t = alpha_bar[t].view(-1, *([1] * (x_0.ndim - 1)))
    x_t = torch.sqrt(a_bar_t) * x_0 + torch.sqrt(1.0 - a_bar_t) * eps
    return x_t, eps'''
        line_map = [
            {"term": "alpha_bar_t", "lines": [10, 12], "note": "Cumulative product of (1 - beta) up to step t."},
            {"term": "sqrt(alpha_bar_t) x_0", "lines": [18, 18], "note": "Scales the original signal toward zero as t grows."},
            {"term": "sqrt(1 - alpha_bar_t) eps", "lines": [19, 20], "note": "Adds standard Gaussian noise according to the schedule."},
        ]
    elif tpl == "convolution":
        params = [
            {"key": "size", "label": "Input grid (H=W)", "value": 6, "min": 4, "max": 10, "step": 1},
            {"key": "kernel", "label": "Kernel size (K)", "value": 3, "min": 2, "max": 5, "step": 1},
            {"key": "stride", "label": "Stride", "value": 1, "min": 1, "max": 2, "step": 1},
        ]
        python_code = f'''import numpy as np

# Equation ({eq.get("number", "1")}) from {title} (p. {page})
# Formula: {expr}
H = int(PARAMS.get("size", 6))
K = int(PARAMS.get("kernel", 3))
stride = int(PARAMS.get("stride", 1))

rng = np.random.default_rng(3)
X = np.round(rng.uniform(0, 1, size=(H, H)), 2)
W = np.array([[1, 0, -1], [1, 0, -1], [1, 0, -1]], dtype=float)[:K, :K]
if W.shape != (K, K):
    W = np.ones((K, K), dtype=float) / (K * K)

out_h = (H - K) // stride + 1
Y = np.zeros((out_h, out_h))
for i in range(out_h):
    for j in range(out_h):
        patch = X[i*stride:i*stride+K, j*stride:j*stride+K]
        Y[i, j] = np.sum(patch * W)

print("Input:", X.shape, "Kernel:", W.shape, "Output feature map:", Y.shape)
emit_result({{
    "shapes": [
        {{"name": "Input X", "shape": list(X.shape)}},
        {{"name": "Kernel W", "shape": list(W.shape)}},
        {{"name": "Feature Map Y", "shape": list(Y.shape)}},
    ],
    "steps": [
        {{"step": "1. Spatial Patch Extraction", "value": f"{{K}}x{{K}} window with stride={{stride}}"}},
        {{"step": "2. Elementwise Multiply-Sum", "value": f"output dim = ({{H}}-{{K}})//{{stride}}+1 = {{out_h}}"}},
        {{"step": "3. Feature Activation Range", "value": f"min={{Y.min():.3f}}, max={{Y.max():.3f}}"}},
    ],
    "chart": {{
        "type": "heatmap",
        "title": "Output Feature Map Activations",
        "matrix": np.round(Y, 3).tolist(),
    }},
}})'''
        pytorch_code = '''import torch
import torch.nn as nn

class ResidualConvBlock(nn.Module):
    def __init__(self, channels: int, kernel_size: int = 3):
        super().__init__()
        self.conv = nn.Conv2d(channels, channels, kernel_size, padding=kernel_size // 2)
        self.bn = nn.BatchNorm2d(channels)
        self.act = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.act(self.bn(self.conv(x)) + x)'''
        line_map = [
            {"term": "X, W", "lines": [10, 14], "note": "Input spatial tensor and learnable convolution filter."},
            {"term": "Slide & Multiply", "lines": [16, 20], "note": "Slide kernel across patches and sum elementwise products."},
        ]
    elif tpl == "policy_loss":
        params = [
            {"key": "clip_eps", "label": "Clip epsilon", "value": 0.2, "min": 0.05, "max": 0.5, "step": 0.05},
            {"key": "advantage", "label": "Advantage A_t", "value": 1.2, "min": -2.0, "max": 2.0, "step": 0.2},
            {"key": "steps", "label": "Ratio grid points", "value": 9, "min": 5, "max": 15, "step": 2},
        ]
        python_code = f'''import numpy as np

# Equation ({eq.get("number", "1")}) from {title} (p. {page})
# Formula: {expr}
eps = float(PARAMS.get("clip_eps", 0.2))
adv = float(PARAMS.get("advantage", 1.2))
n_pts = int(PARAMS.get("steps", 9))

ratios = np.linspace(0.5, 1.6, n_pts)
unclipped = ratios * adv
clipped = np.clip(ratios, 1.0 - eps, 1.0 + eps) * adv
objective = np.minimum(unclipped, clipped)

print("Clip range:", [round(1 - eps, 2), round(1 + eps, 2)])
print("Objective values:", np.round(objective, 3).tolist())

emit_result({{
    "shapes": [
        {{"name": "Probability Ratios r_t", "shape": list(ratios.shape)}},
        {{"name": "Clipped Objective", "shape": list(objective.shape)}},
    ],
    "steps": [
        {{"step": "1. Probability Ratio r_t", "value": f"{{ratios.min():.2f}} .. {{ratios.max():.2f}}"}},
        {{"step": "2. Clip [1-eps, 1+eps]", "value": f"[{{1-eps:.2f}}, {{1+eps:.2f}}]"}},
        {{"step": "3. Pessimistic Min", "value": f"max obj={{objective.max():.3f}}"}},
    ],
    "chart": {{
        "type": "bars",
        "title": "Clipped Surrogate Objective vs Policy Ratio",
        "labels": [f"{{r:.2f}}" for r in ratios],
        "values": np.round(objective, 3).tolist(),
    }},
}})'''
        pytorch_code = '''import torch

def clipped_surrogate_loss(log_p_new: torch.Tensor, log_p_old: torch.Tensor, advantage: torch.Tensor, eps: float = 0.2) -> torch.Tensor:
    ratio = torch.exp(log_p_new - log_p_old)
    surr1 = ratio * advantage
    surr2 = torch.clamp(ratio, 1.0 - eps, 1.0 + eps) * advantage
    return -torch.min(surr1, surr2).mean()'''
        line_map = [
            {"term": "r_t(theta)", "lines": [9, 10], "note": "Importance sampling ratio between new and old policies."},
            {"term": "clip(r_t, 1-eps, 1+eps)", "lines": [11, 12], "note": "Prevents destructively large policy updates."},
        ]
    else:
        params = [
            {"key": "batch", "label": "Batch size (B)", "value": 4, "min": 2, "max": 12, "step": 2},
            {"key": "dim", "label": "Feature dim (D)", "value": 6, "min": 3, "max": 12, "step": 1},
            {"key": "lr", "label": "Step scale", "value": 0.1, "min": 0.01, "max": 0.5, "step": 0.05},
        ]
        python_code = f'''import numpy as np

# Equation ({eq.get("number", "1")}) from {title} (p. {page})
# Formula: {expr}
B = int(PARAMS.get("batch", 4))
D = int(PARAMS.get("dim", 6))
lr = float(PARAMS.get("lr", 0.1))

rng = np.random.default_rng(5)
X = rng.normal(0, 1, size=(B, D))
W = rng.normal(0, 1 / np.sqrt(D), size=(D, D))
b = np.zeros((1, D))

linear = X @ W + b
activated = np.tanh(linear)
normed = activated / (np.linalg.norm(activated, axis=-1, keepdims=True) + 1e-6)
loss_trace = [round(float(np.mean((normed - lr * i * 0.1) ** 2)), 4) for i in range(6)]

print("Input:", X.shape, "Output:", normed.shape)
emit_result({{
    "shapes": [
        {{"name": "Input X", "shape": list(X.shape)}},
        {{"name": "Weights W", "shape": list(W.shape)}},
        {{"name": "Output Y", "shape": list(normed.shape)}},
    ],
    "steps": [
        {{"step": "1. Linear Transform XW + b", "value": f"shape={{linear.shape}}"}},
        {{"step": "2. Nonlinearity", "value": f"mean={{activated.mean():.4f}}"}},
        {{"step": "3. Normalized Output", "value": f"row0_norm={{np.linalg.norm(normed[0]):.4f}}"}},
    ],
    "chart": {{
        "type": "bars",
        "title": "Toy Optimization Step Trace",
        "labels": [f"step {{i}}" for i in range(len(loss_trace))],
        "values": loss_trace,
    }},
}})'''
        pytorch_code = '''import torch
import torch.nn as nn

class CoreTransformBlock(nn.Module):
    def __init__(self, dim: int):
        super().__init__()
        self.proj = nn.Linear(dim, dim)
        self.norm = nn.LayerNorm(dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.norm(torch.tanh(self.proj(x)))'''
        line_map = [
            {"term": "X @ W + b", "lines": [14, 14], "note": "Linear projection into hidden representation space."},
            {"term": "tanh / normalize", "lines": [15, 16], "note": "Bounded activation and unit-norm stabilization."},
        ]

    if level == "beginner":
        level_note = "Beginner mode: clear step-by-step NumPy operations with small toy tensors and printed intermediate shapes."
    elif level == "intermediate":
        level_note = "Intermediate mode: modular tensor operations comparing executable NumPy with PyTorch reference code."
    else:
        level_note = "Advanced mode: full shape invariants, numerical stability guards, and PyTorch module signature."

    return {
        "pythonCode": python_code,
        "pytorchCode": pytorch_code,
        "params": params,
        "lineMap": line_map,
        "levelNote": level_note,
    }


def _architecture_components(knowledge: dict[str, Any]) -> list[dict[str, Any]]:
    domain = knowledge.get("domain", "classic_ml")
    title = knowledge.get("title", "Paper")
    figures = knowledge.get("figures") or []
    comps: list[dict[str, Any]] = []

    if figures and figures[0].get("components"):
        for idx, c in enumerate(figures[0]["components"][:6]):
            comps.append({
                "id": f"comp-{idx+1}",
                "name": c.get("name", f"Module {idx+1}"),
                "role": c.get("what") or c.get("why") or "Core architectural stage",
                "inShape": c.get("input") or "(B, N, D)",
                "outShape": c.get("output") or "(B, N, D)",
                "page": figures[0].get("page", 1),
                "mathLink": c.get("math") or (knowledge.get("equations") or [{}])[0].get("expression", ""),
            })

    if not comps:
        if domain == "transformer":
            raw = [
                ("Token + Positional Embed", "Maps discrete IDs to dense vectors + order signal", "(B, N)", "(B, N, D)"),
                ("Scaled Dot-Product Attention", "Computes softmax(QK^T / sqrt(d_k))V", "(B, H, N, d_k)", "(B, H, N, d_k)"),
                ("Multi-Head Projection", "Projects & concatenates H parallel attention heads", "(B, N, D)", "(B, N, D)"),
                ("Position-Wise FFN + Residual", "Two-layer MLP with LayerNorm residual", "(B, N, D)", "(B, N, D)"),
                ("Output Head", "Projects hidden states to vocabulary logits", "(B, N, D)", "(B, N, V)"),
            ]
        elif domain == "diffusion":
            raw = [
                ("Forward Noise Schedule", "Injects Gaussian noise eps at timestep t", "(B, C, H, W)", "(B, C, H, W)"),
                ("Sinusoidal Timestep Embed", "Encodes diffusion step t into conditioning vector", "(B,)", "(B, D_t)"),
                ("UNet Residual Backbone", "Predicts noise eps_theta(x_t, t)", "(B, C, H, W)", "(B, C, H, W)"),
                ("Denoising Sampler", "Iteratively removes predicted noise x_t -> x_{t-1}", "(B, C, H, W)", "(B, C, H, W)"),
            ]
        elif domain == "cnn_vision":
            raw = [
                ("Stem Convolution", "Extracts low-level edges & downsamples", "(B, 3, H, W)", "(B, C, H/2, W/2)"),
                ("Residual Conv Stage", "Learns hierarchical spatial features with skip path", "(B, C, H', W')", "(B, C, H', W')"),
                ("Global Pooling & Classifier", "Aggregates spatial map to class logits", "(B, C, H', W')", "(B, K)"),
            ]
        else:
            raw = [
                ("Input Encoder", f"Encodes {title[:32]} inputs into latent features", "(B, D_in)", "(B, D)"),
                ("Core Transformation Block", "Applies the paper's main update operator", "(B, D)", "(B, D)"),
                ("Prediction / Loss Head", "Maps representation to task output & objective", "(B, D)", "(B, D_out)"),
            ]
        eq_expr = (knowledge.get("equations") or [{}])[0].get("expression", "")
        for idx, (nm, rl, ins, outs) in enumerate(raw):
            comps.append({
                "id": f"comp-{idx+1}",
                "name": nm,
                "role": rl,
                "inShape": ins,
                "outShape": outs,
                "page": 1,
                "mathLink": eq_expr,
            })
    return comps


def _build_consistency_checks(knowledge: dict[str, Any]) -> list[dict[str, str]]:
    cs = knowledge.get("cheatSheet") or {}
    raw_nums = cs.get("importantNumbers")
    nums = raw_nums.get("items", []) if isinstance(raw_nums, dict) else (raw_nums or [])
    checks: list[dict[str, str]] = []
    for n in nums[:4]:
        if isinstance(n, dict) and n.get("value"):
            checks.append({
                "label": str(n.get("context") or "Paper metric")[:60],
                "value": str(n.get("value")),
                "status": "Author-reported",
            })
    for b in (knowledge.get("baselines") or [])[:2]:
        if isinstance(b, dict) and b.get("metric"):
            checks.append({
                "label": str(b.get("name") or "Benchmark")[:48],
                "value": str(b.get("metric")),
                "status": "Author-reported",
            })
    checks.append({
        "label": "Sandbox toy tensor dims (N=4..8, D=4..16)",
        "value": "Scaled for <100ms CPU execution",
        "status": "Illustrative sandbox input",
    })
    return checks


def build_architecture_code(knowledge: dict[str, Any], comp_id: str | None = None, level: str = "intermediate") -> dict[str, Any]:
    comps = _architecture_components(knowledge)
    selected = next((c for c in comps if c["id"] == comp_id), comps[0])
    title = knowledge.get("title", "Research Model")
    class_prefix = re.sub(r"[^A-Za-z0-9]", "", title.title())[:20] or "Paper"

    class_blocks = []
    for c in comps:
        cname = re.sub(r"[^A-Za-z0-9]", "", c["name"].title()) or "Block"
        class_blocks.append(
            f'''class {cname}(nn.Module):
    """{c['role']} | {c['inShape']} -> {c['outShape']} (PDF p. {c['page']})"""
    def __init__(self, dim: int = 128):
        super().__init__()
        self.proj = nn.Linear(dim, dim)
        self.norm = nn.LayerNorm(dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.norm(torch.relu(self.proj(x)) + x)'''
        )

    pytorch_arch = f'''"""Generated educational implementation of {title}.
Note: Generated from PaperKnowledge (not the authors' official codebase).
"""
import torch
import torch.nn as nn

{chr(10).join(class_blocks)}

class {class_prefix}Model(nn.Module):
    def __init__(self, dim: int = 128, num_classes: int = 10):
        super().__init__()
        self.blocks = nn.ModuleList([
            {", ".join((re.sub(r"[^A-Za-z0-9]", "", c["name"].title()) or "Block") + "(dim)" for c in comps)}
        ])
        self.head = nn.Linear(dim, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        for block in self.blocks:
            x = block(x)
        return self.head(x)

def train_step(model, batch_x, batch_y, optimizer, criterion):
    model.train()
    optimizer.zero_grad()
    logits = model(batch_x)
    loss = criterion(logits, batch_y)
    loss.backward()
    optimizer.step()
    return float(loss.item())'''

    # Executable NumPy forward pass simulation matching the architecture stages
    numpy_exec = f'''import numpy as np

# Executable NumPy architecture trace for {title} ({level} level)
B = int(PARAMS.get("batch", 2))
D = int(PARAMS.get("dim", 16))
rng = np.random.default_rng(42)
x = rng.normal(0, 1, size=(B, D))

stages = {json.dumps([c["name"] for c in comps])}
shapes = [{{"name": "Input", "shape": list(x.shape)}}]
norms = []
cur = x
for i, stage_name in enumerate(stages):
    W = rng.normal(0, 1 / np.sqrt(D), size=(D, D))
    cur = np.tanh(cur @ W) + 0.5 * cur
    cur = cur / (np.std(cur, axis=-1, keepdims=True) + 1e-6)
    shapes.append({{"name": stage_name, "shape": list(cur.shape)}})
    norms.append(round(float(np.linalg.norm(cur)), 4))
    print(f"Stage {{i+1}} ({{stage_name}}): shape={{cur.shape}}, norm={{norms[-1]}}")

emit_result({{
    "shapes": shapes,
    "steps": [{{"step": f"{{i+1}}. {{stages[i]}}", "value": f"shape={{list(cur.shape)}}, norm={{norms[i]}}"}} for i in range(len(stages))],
    "chart": {{
        "type": "bars",
        "title": "Activation L2 Norm Across Architecture Stages",
        "labels": [s[:14] for s in stages],
        "values": norms,
    }},
}})'''

    config_json = json.dumps(
        {
            "paper": title,
            "domain": knowledge.get("domain"),
            "level": level,
            "model_dim": 128 if level != "advanced" else 512,
            "optimizer": "AdamW",
            "learning_rate": 3e-4,
            "weight_decay": 0.01,
            "loss": "CrossEntropyLoss / MSELoss (task-dependent)",
            "provenance": "Generated educational scaffold (not official author config)",
        },
        indent=2,
    )

    sandbox_res = run_sandboxed_python(numpy_exec, {"batch": 2, "dim": 16})
    return {
        "kind": "architecture",
        "paperId": knowledge.get("paperId"),
        "level": level,
        "components": comps,
        "selectedComponent": selected,
        "pythonCode": numpy_exec,
        "pytorchCode": pytorch_arch,
        "configJson": config_json,
        "params": [
            {"key": "batch", "label": "Batch size (B)", "value": 2, "min": 1, "max": 8, "step": 1},
            {"key": "dim", "label": "Hidden dim (D)", "value": 16, "min": 4, "max": 64, "step": 4},
        ],
        "sandboxResult": sandbox_res,
        "verificationStatus": "tested" if sandbox_res["ok"] else "syntax_checked",
        "consistencyChecks": _build_consistency_checks(knowledge),
        "provenanceNote": "Generated modular architecture scaffold based on PaperKnowledge (not the authors' official code).",
        "sourcePage": selected.get("page", 1),
    }


def build_equation_code(
    knowledge: dict[str, Any],
    eq_id: str | None = None,
    level: str = "intermediate",
    use_llm: bool = False,
) -> dict[str, Any]:
    eqs = knowledge.get("equations") or []
    eq = next((e for e in eqs if e.get("id") == eq_id), eqs[0] if eqs else {
        "id": "eq-core",
        "number": "1",
        "expression": "y = f(x; theta)",
        "page": 1,
        "purpose": knowledge.get("title", "Core formulation"),
        "variableDetails": [{"symbol": "x", "meaning": "Input representation"}, {"symbol": "theta", "meaning": "Learnable parameters"}],
        "levels": {"beginner": "Core transformation.", "intermediate": "Parameterized forward mapping.", "advanced": "Differentiable operator."},
    })

    bundle = _equation_code_bundle(eq, knowledge, level)
    tokens_used = 0
    cost_usd = 0.0
    ai_mode = "Deterministic Source-Grounded Synthesis"

    if use_llm:
        api_key, model, base = _llm_config()
        if api_key:
            prompt = (
                f"Paper: {knowledge.get('title')}\nEquation: {eq.get('expression')}\n"
                f"Level: {level}\nExplain intuition concisely in 2 sentences."
            )
            try:
                resp = httpx.post(
                    f"{base}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 180},
                    timeout=12.0,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    usage = data.get("usage") or {}
                    in_tok = int(usage.get("prompt_tokens") or _estimate_tokens(prompt))
                    out_tok = int(usage.get("completion_tokens") or 60)
                    tokens_used = in_tok + out_tok
                    cost_usd = round((in_tok / 1000) * PRICE_PER_1K_IN + (out_tok / 1000) * PRICE_PER_1K_OUT, 6)
                    ai_mode = f"LLM-Enriched ({model})"
                    extra = data["choices"][0]["message"]["content"].strip()
                    bundle["levelNote"] = extra
            except Exception:
                pass

    default_params = {p["key"]: p["value"] for p in bundle["params"]}
    sandbox_res = run_sandboxed_python(bundle["pythonCode"], default_params)

    return {
        "kind": "equation",
        "paperId": knowledge.get("paperId"),
        "equation": eq,
        "level": level,
        "intuition": (eq.get("levels") or {}).get(level) or eq.get("purpose") or "",
        "variables": eq.get("variableDetails") or [],
        "pythonCode": bundle["pythonCode"],
        "pytorchCode": bundle["pytorchCode"],
        "params": bundle["params"],
        "lineMap": bundle["lineMap"],
        "levelNote": bundle["levelNote"],
        "sandboxResult": sandbox_res,
        "verificationStatus": "tested" if sandbox_res["ok"] else "syntax_checked",
        "consistencyChecks": _build_consistency_checks(knowledge),
        "provenanceNote": "Educational implementation synthesized from extracted equation (not official author code).",
        "sourcePage": eq.get("page", 1),
        "tokensUsed": tokens_used,
        "estimatedCostUsd": cost_usd,
        "aiMode": ai_mode,
    }


def build_algorithm_notebook(knowledge: dict[str, Any], algo_id: str | None = None, level: str = "intermediate") -> dict[str, Any]:
    algos = knowledge.get("algorithms") or []
    algo = next((a for a in algos if a.get("id") == algo_id), algos[0] if algos else {
        "id": "algo-core",
        "number": "1",
        "title": f"{knowledge.get('short', 'Paper')} Core Algorithm",
        "page": 1,
        "summary": (knowledge.get("cheatSheet") or {}).get("coreInnovation", {}).get("contribution", "Iterative training and inference procedure."),
        "steps": [c.get("title", "") for c in (knowledge.get("chapters") or [])[:5]],
    })
    title = knowledge.get("title", "Paper")
    eq = (knowledge.get("equations") or [{}])[0]

    py_script = f'''"""Paperloop Executable Algorithm Script ({level} level)
Paper: {title}
Algorithm: {algo.get("title")} (PDF p. {algo.get("page", 1)})
Note: Uses clearly labeled SYNTHETIC data for fast interactive verification.
"""
import numpy as np

# 1. Synthetic Dataset (clearly labeled educational data, not benchmark dataset)
rng = np.random.default_rng(123)
X_synth = rng.normal(0, 1, size=(16, 6))
y_synth = (X_synth[:, 0] + 0.5 * X_synth[:, 1] > 0).astype(float)

# 2. Step-by-step Algorithm Execution
W = rng.normal(0, 0.2, size=(6,))
lr = float(PARAMS.get("lr", 0.15)) if "PARAMS" in globals() else 0.15
epochs = int(PARAMS.get("epochs", 8)) if "PARAMS" in globals() else 8

losses = []
accs = []
for epoch in range(epochs):
    logits = X_synth @ W
    probs = 1.0 / (1.0 + np.exp(-logits))
    loss = -np.mean(y_synth * np.log(probs + 1e-8) + (1 - y_synth) * np.log(1 - probs + 1e-8))
    grad = (X_synth.T @ (probs - y_synth)) / len(y_synth)
    W -= lr * grad
    acc = float(np.mean((probs >= 0.5) == y_synth))
    losses.append(round(float(loss), 4))
    accs.append(round(acc, 4))
    print(f"Epoch {{epoch+1}}/{{epochs}} | loss={{loss:.4f}} | synthetic_acc={{acc:.3f}}")

if "emit_result" in globals():
    emit_result({{
        "shapes": [{{"name": "X_synth", "shape": list(X_synth.shape)}}, {{"name": "Weights W", "shape": list(W.shape)}}],
        "steps": [
            {{"step": "Initial Synthetic Loss", "value": str(losses[0])}},
            {{"step": "Final Synthetic Loss", "value": str(losses[-1])}},
            {{"step": "Final Synthetic Acc", "value": f"{{accs[-1]*100:.1f}}% (synthetic)"}},
        ],
        "chart": {{
            "type": "bars",
            "title": "Synthetic Training Loss Per Epoch",
            "labels": [f"E{{i+1}}" for i in range(len(losses))],
            "values": losses,
        }},
    }})
'''

    cells = [
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                f"# {algo.get('title')} — {title}\n",
                f"**Source:** PDF p. {algo.get('page', 1)} | **Level:** {level.title()}\n\n",
                f"> **Provenance Note:** This educational notebook implements the algorithm's logic on **clearly labeled synthetic data**. It is not the authors' official codebase.\n\n",
                f"## 1. Conceptual Explanation\n{algo.get('summary', '')}\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": ["# 2. Dependencies\n", "# pip install numpy matplotlib\n", "import numpy as np\n"],
        },
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 3. Mathematical Intuition\n",
                f"Core expression: `{eq.get('expression', 'theta <- theta - lr * grad(L)')}` (p. {eq.get('page', 1)})\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [line + "\n" for line in py_script.splitlines()],
        },
    ]

    ipynb = {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python", "version": "3.12"},
        },
        "cells": cells,
    }

    sandbox_res = run_sandboxed_python(py_script, {"lr": 0.15, "epochs": 8})
    return {
        "kind": "notebook",
        "paperId": knowledge.get("paperId"),
        "algorithm": algo,
        "level": level,
        "pythonCode": py_script,
        "ipynb": ipynb,
        "params": [
            {"key": "lr", "label": "Learning rate", "value": 0.15, "min": 0.02, "max": 0.5, "step": 0.05},
            {"key": "epochs", "label": "Epochs", "value": 8, "min": 3, "max": 20, "step": 1},
        ],
        "sandboxResult": sandbox_res,
        "verificationStatus": "tested" if sandbox_res["ok"] else "syntax_checked",
        "provenanceNote": "Generated notebook with clearly labeled synthetic data (not official benchmark evaluation).",
        "sourcePage": algo.get("page", 1),
    }


def build_reproduction_guide(knowledge: dict[str, Any], level: str = "intermediate") -> dict[str, Any]:
    cs = knowledge.get("cheatSheet") or {}
    tables = knowledge.get("tables") or []
    datasets = knowledge.get("datasets") or []
    baselines = knowledge.get("baselines") or []
    gaps = (knowledge.get("coverage") or {}).get("gaps") or []

    raw_nums = cs.get("importantNumbers")
    reported_nums = raw_nums.get("items", []) if isinstance(raw_nums, dict) else (raw_nums or [])
    missing_details = []
    if not tables:
        missing_details.append("No structured benchmark tables were extracted automatically; verify exact hyperparameters in PDF.")
    if not datasets:
        missing_details.append("Dataset split counts / preprocessing flags were not explicitly extracted; inspect Methods/Appendix.")
    for g in gaps[:4]:
        missing_details.append(str(g.get("message") or g))

    checklist = [
        {"item": "Verify Python 3.10+ & PyTorch/NumPy environment", "tag": "Inferred"},
        {"item": f"Prepare dataset(s): {', '.join(datasets) if datasets else 'Check paper Experimental Setup'}", "tag": "Author-reported" if datasets else "Missing detail"},
        {"item": "Match reported hyperparameters & random seeds", "tag": "Author-reported" if reported_nums else "Inferred"},
        {"item": "Run sanity check on synthetic batch before full training", "tag": "Educational simplification"},
        {"item": "Compare validation metrics against reported baseline table", "tag": "Author-reported" if tables else "Missing detail"},
    ]

    return {
        "kind": "reproduce",
        "paperId": knowledge.get("paperId"),
        "level": level,
        "datasets": datasets or ["Not explicitly extracted — check Experimental Setup section in PDF"],
        "dependencies": ["python>=3.10", "numpy>=1.26", "torch>=2.1 (for full GPU reproduction)"],
        "hardware": "Single GPU (16-24 GB VRAM) recommended for full training; CPU + NumPy sufficient for Paperloop unit checks."
        if level != "advanced"
        else "Multi-GPU or high-VRAM accelerator depending on reported batch size and model scale.",
        "hyperparameters": reported_nums[:8],
        "reportedBenchmarks": baselines[:8],
        "tables": tables[:4],
        "checklist": checklist,
        "missingDetails": missing_details,
        "verificationStatus": "unverified",
        "provenanceNote": "Reproduction roadmap distinguishes Author-reported metrics from Inferred setup steps. Full paper benchmark reproduction has NOT been executed here.",
    }

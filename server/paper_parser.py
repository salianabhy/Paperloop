"""Section-aware PDF & paper structure parser for Paperloop.

Extracts:
  - Full document hierarchy (sections, subsections, appendices)
  - Multi-line & numbered equations with surrounding context
  - Tables (via PyMuPDF find_tables + caption/row fallback)
  - Figures, subfigures (a)/(b)/(c), surrounding references, and components
  - Algorithms / pseudocode blocks
  - Datasets, baselines, hyperparameters, and benchmark metrics
  - OCR check for scanned PDFs (uses PyMuPDF OCR if tesseract is installed;
    otherwise explicitly flags needsOcr without faking content)
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import shutil
from typing import Any

from pypdf import PdfReader

try:
    import pymupdf as fitz  # PyMuPDF
except ImportError:  # pragma: no cover
    fitz = None


STOPWORDS = set(
    """
    the and for that with this from are was were have has had into using used use based our their
    paper model method results data show shows shown approach proposed propose present presents
    introduce introduces study work time also more than such between when where which while over
    can may these those achieve achieves achieved across however therefore thus furthermore moreover
    table figure fig eq section appendix page both each other many most some very well high low
    first second third new one two three four five six seven eight nine ten et al
    """.split()
)

DOMAIN_KEYWORDS: dict[str, list[str]] = {
    "transformer": [
        "transformer", "self-attention", "attention", "query", "key", "value",
        "token", "embedding", "positional", "multi-head", "decoder", "encoder",
        "softmax", "bleu", "llm", "language model", "bert", "gpt",
    ],
    "cnn_vision": [
        "convolutional", "convolution", "cnn", "kernel", "filter", "pooling",
        "resnet", "residual", "feature map", "imagenet", "cifar", "stride",
        "patch", "vision transformer", "vit", "segmentation", "object detection",
    ],
    "diffusion": [
        "diffusion", "denoise", "denoising", "ddpm", "noise schedule", "gaussian noise",
        "reverse process", "forward process", "score matching", "latent diffusion",
        "unet", "u-net", "fid", "sampling steps", "markov chain",
    ],
    "robotics": [
        "robot", "robotics", "manipulation", "robot policy", "visuomotor policy", "trajectory", "gripper",
        "action", "observation", "control", "kinematic", "demonstration", "actuator",
        "embodied", "navigation", "arm", "sim-to-real",
    ],
    "classic_ml": [
        "regression", "classification", "decision boundary", "random forest",
        "gradient boosting", "svm", "support vector", "clustering", "k-means",
        "pca", "gaussian mixture", "bayesian", "feature importance", "logistic",
        "neural network", "dataset", "distribution",
    ],
    "systems": [
        "latency", "throughput", "distributed", "cache", "scheduler", "memory",
        "kernel", "gpu", "cluster", "shard", "replica", "consensus", "rpc",
        "bandwidth", "compiler", "quantization", "kv cache", "pipeline",
        "communication", "node", "worker", "queue",
    ],
    "rl": [
        "reinforcement learning", "reward", "policy", "value function", "q-learning",
        "ppo", "grpo", "advantage", "episode", "environment", "agent", "mdp",
        "actor-critic", "exploration", "rollout",
    ],
    "retrieval": [
        "retrieval", "rag", "dense vector", "embedding", "index", "corpus",
        "passage", "retriever", "generator", "bm25", "faiss", "wikipedia",
        "grounding", "knowledge", "citation",
    ],
    "geometry3d": [
        "nerf", "radiance field", "ray marching", "voxel", "point cloud",
        "mesh", "3d", "view synthesis", "camera pose", "rendering", "depth",
        "gaussian splatting", "psnr", "opacity", "density",
    ],
}

DOMAIN_LABELS: dict[str, str] = {
    "transformer": "Attention & Sequence Modeling",
    "cnn_vision": "Spatial Feature Extraction",
    "diffusion": "Iterative Denoising Process",
    "robotics": "Perception-to-Action Loop",
    "classic_ml": "Distribution & Decision Boundary",
    "systems": "Distributed Execution & Flow",
    "rl": "Agent-Environment Feedback Loop",
    "retrieval": "Retrieve-Then-Generate Loop",
    "geometry3d": "3D Ray & Scene Synthesis",
}

SECTION_HEAD_RE = re.compile(
    r"^\s*(?:(\d+(?:\.\d+)*\.?)\s+|([A-Z]\.\d*(?:\.\d+)*\.?)\s+)?([A-Z][A-Za-z0-9 ,:/&\-]{2,64})\s*$"
)

KNOWN_SECTION_KEYS: list[tuple[str, re.Pattern[str]]] = [
    ("abstract", re.compile(r"\babstract\b", re.I)),
    ("introduction", re.compile(r"\b(?:introduction|motivation|overview)\b", re.I)),
    ("background", re.compile(r"\b(?:background|related work|prior work|preliminaries|literature)\b", re.I)),
    ("problem", re.compile(r"\b(?:problem|formulation|task definition|setup)\b", re.I)),
    ("method", re.compile(r"\b(?:method|methodology|approach|architecture|model|framework|system|design|algorithm)\b", re.I)),
    ("math", re.compile(r"\b(?:theoretical|analysis|objective|loss|derivation|proof|complexity)\b", re.I)),
    ("experiments", re.compile(r"\b(?:experiment|evaluation|dataset|implementation|training|hyperparameter)\b", re.I)),
    ("results", re.compile(r"\b(?:result|benchmark|finding|ablation|empirical|comparison|performance)\b", re.I)),
    ("limitations", re.compile(r"\b(?:limitation|broader impact|ethical|failure|caveat|challenge)\b", re.I)),
    ("conclusion", re.compile(r"\b(?:conclusion|summary|future work|discussion|application)\b", re.I)),
    ("appendix", re.compile(r"\b(?:appendix|supplementary)\b", re.I)),
]

COMMON_VAR_HINTS: dict[str, str] = {
    "Q": "Query vectors (what each token seeks)",
    "K": "Key vectors (what each token offers)",
    "V": "Value vectors (content blended by weights)",
    "d_k": "Key dimension (prevents dot-product saturation)",
    "dₖ": "Key dimension (prevents dot-product saturation)",
    "x": "Input representation or state",
    "y": "Ground-truth target output",
    "ŷ": "Predicted model output",
    "θ": "Learnable model parameters",
    "α": "Step or schedule weight",
    "β": "Noise variance schedule",
    "σ": "Activation function or volume density",
    "λ": "Regularization or balancing weight",
    "ε": "Gaussian noise sample",
    "ϵ": "Gaussian noise sample",
    "ℒ": "Training loss objective",
    "L": "Loss objective or layer count",
    "t": "Timestep index",
    "n": "Sequence length or sample count",
    "π": "Learned policy distribution",
    "γ": "Discount factor",
    "τ": "Temperature scaling factor",
}


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def short(text: str, limit: int = 38) -> str:
    words = clean(text).strip(" ,.;:—-").split()
    out = ""
    for w in words:
        if len(out) + len(w) + (1 if out else 0) > limit:
            break
        out = (out + " " + w).strip()
    return out or clean(text)[:limit]


def split_sentences(text: str) -> list[str]:
    text = clean(text)
    raw = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9(\[])", text)
    out = []
    for s in raw:
        s = s.strip()
        if 32 <= len(s) <= 760 and len(re.findall(r"[A-Za-z]", s)) > len(s) * 0.40:
            out.append(s)
    return out


def ocr_available() -> bool:
    return bool(fitz is not None and shutil.which("tesseract"))


def detect_domain(full_text: str) -> tuple[str, dict[str, int]]:
    low = full_text.lower()
    scores: dict[str, int] = {}
    for domain, kws in DOMAIN_KEYWORDS.items():
        score = 0
        for kw in kws:
            hits = len(re.findall(r"\b" + re.escape(kw) + r"\b", low))
            score += hits * (2 if " " in kw or "-" in kw else 1)
        scores[domain] = score
    best = max(scores.items(), key=lambda kv: kv[1])
    if best[1] == 0:
        return "classic_ml", scores
    return best[0], scores


def extract_top_terms(text: str, limit: int = 16) -> list[str]:
    counts: dict[str, int] = {}
    display: dict[str, str] = {}
    for w in re.findall(r"\b[A-Za-z][A-Za-z0-9-]{3,22}\b", text):
        low = w.lower()
        if low in STOPWORDS or low.isdigit():
            continue
        counts[low] = counts.get(low, 0) + (2 if w[0].isupper() and not w.isupper() else 1)
        display.setdefault(low, w)
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [display[k] for k, _ in ranked[:limit]]


def explain_variables(variables: list[str], context: str) -> list[dict[str, str]]:
    out = []
    for v in variables[:6]:
        m = re.search(
            rf"\b{re.escape(v)}\b\s+(?:is|denotes|represents|stands for|refers to)\s+([^.;,]{{6,58}})",
            context,
            re.I,
        )
        meaning = clean(m.group(1)) if m else COMMON_VAR_HINTS.get(v, "symbol in paper formulation")
        out.append({"symbol": v, "meaning": meaning[:68]})
    return out


def _classify_section_key(heading: str) -> str:
    for key, pat in KNOWN_SECTION_KEYS:
        if pat.search(heading):
            return key
    return "method"


def _classify_sentence_bucket(sent: str) -> str:
    if re.search(r"\b(limitation|weakness|drawback|however|future work|bias|constraint|expensive|fail|struggle|bottleneck|caveat)\b", sent, re.I):
        return "limitations"
    if re.search(r"\b(outperform|achiev|state-of-the-art|sota|accuracy|bleu|fid|psnr|f1|rouge|score|benchmark|result|improv|table \d|ablation)\b", sent, re.I):
        return "results"
    if re.search(r"\b(dataset|corpus|collected|trained on|evaluate|benchmark|hyperparameter|learning rate|batch size|optimizer|adam|gpu|tpu|epoch)\b", sent, re.I):
        return "experiments"
    if re.search(r"\b(equation|formula|loss|objective|gradient|softmax|probability|maximize|minimize|distribution|expectation|theorem|lemma|variance|complexity|O\()\b", sent, re.I):
        return "math"
    if re.search(r"\b(architect|encoder|decoder|layer|module|component|pipeline|algorithm|mechanism|step|propose|framework|design|block)\b", sent, re.I):
        return "method"
    if re.search(r"\b(previous|prior|existing|traditional|conventional|earlier|unlike|challenge|problem|motivat)\b", sent, re.I):
        return "background"
    if re.search(r"\b(conclud|summary|application|real-world|deploy|impact|enable|open-source|future)\b", sent, re.I):
        return "conclusion"
    return "introduction"


def extract_equations(pages: list[tuple[int, str]]) -> list[dict[str, Any]]:
    """Extract numbered, multi-line merged, and inline equations with variable explanations."""
    eq_signals = re.compile(
        r"(?:softmax|arg\s*max|arg\s*min|log\s*p|exp\s*\(|sqrt|∑|∫|∏|∇|≈|≤|≥|∈|∝|θ|α|β|γ|σ|λ|μ|ω|τ|ℒ|𝔼|ℝ|Q\s*K|d_?k|F\s*\(\s*x\s*\)|L\s*\(\s*θ)",
        re.I,
    )
    numbered_pat = re.compile(r"([A-Za-zα-ωΑ-Ωℒ𝔼∑∫∇][^.;]{6,180}=[^.;]{3,180})\s*\((\d{1,2})\)")
    equations: list[dict[str, Any]] = []
    seen: set[str] = set()

    for page_num, text in pages:
        for m in numbered_pat.finditer(text):
            expr = clean(m.group(1))
            eq_num = m.group(2)
            key = re.sub(r"\s+", "", expr)[:40]
            if key in seen or len(expr) < 10:
                continue
            seen.add(key)
            ctx_start = max(0, m.start() - 220)
            ctx_end = min(len(text), m.end() + 220)
            context = clean(text[ctx_start:ctx_end])
            vars_found = sorted(
                set(re.findall(r"\b([A-Za-z](?:_[A-Za-z0-9]+)?|[θσμλγβατ])\b", expr))
                - {"a", "I", "in", "of", "to", "is", "or", "if", "at"}
            )[:6]
            v_details = explain_variables(vars_found, context)
            equations.append(
                {
                    "id": f"eq-{eq_num}-p{page_num}",
                    "number": eq_num,
                    "expression": expr[:200],
                    "page": page_num,
                    "variables": vars_found,
                    "variableDetails": v_details,
                    "context": context[:340],
                    "reported": True,
                }
            )
            if len(equations) >= 16:
                return equations

    if len(equations) < 4:
        for page_num, text in pages:
            for sent in split_sentences(text):
                if "=" in sent and eq_signals.search(sent):
                    m = re.search(r"([A-Za-zα-ωΑ-Ωℒ𝔼][^.;]{4,110}=[^.;]{3,110})", sent)
                    if not m:
                        continue
                    expr = clean(m.group(1))
                    key = re.sub(r"\s+", "", expr)[:40]
                    if key in seen:
                        continue
                    seen.add(key)
                    vars_found = sorted(
                        set(re.findall(r"\b([A-Za-z]|[θσμλγβατ])\b", expr)) - {"a", "I"}
                    )[:6]
                    equations.append(
                        {
                            "id": f"eq-p{page_num}-{len(equations)+1}",
                            "number": str(len(equations) + 1),
                            "expression": expr[:200],
                            "page": page_num,
                            "variables": [v for v in vars_found if v],
                            "variableDetails": explain_variables([v for v in vars_found if v], sent),
                            "context": sent[:340],
                            "reported": True,
                        }
                    )
                    if len(equations) >= 10:
                        return equations
    return equations


def extract_algorithms(pages: list[tuple[int, str]]) -> list[dict[str, Any]]:
    algos: list[dict[str, Any]] = []
    seen = set()
    pat = re.compile(r"(Algorithm\s+(\d+)\s*[:.—-]?\s*([^\n.]{4,90}))", re.I)
    for page_num, text in pages:
        for m in pat.finditer(text):
            num = m.group(2)
            if num in seen:
                continue
            seen.add(num)
            snippet = clean(text[m.start() : min(len(text), m.start() + 500)])
            steps = [s.strip() for s in re.split(r"(?:\d+\s*[.:)]\s*|;\s*)", snippet[len(m.group(1)):]) if len(s.strip()) > 12][:6]
            algos.append(
                {
                    "id": f"alg-{num}-p{page_num}",
                    "number": num,
                    "title": clean(m.group(3))[:80],
                    "page": page_num,
                    "steps": steps or [snippet[:220]],
                    "summary": snippet[:280],
                }
            )
            if len(algos) >= 6:
                return algos
    return algos


def extract_metrics_detailed(pages: list[tuple[int, str]]) -> list[dict[str, Any]]:
    metric_pat = re.compile(
        r"(\b\d+(?:\.\d+)?\s*(?:[%×](?!\w)|(?:percent|dB|BLEU|FID|PSNR|SSIM|ROUGE(?:-L|-1|-2)?|F1|AUC|mAP|IoU|EM|ACC|accuracy|ms|sec(?:onds?)?|hours?|days?|GB|MB|TB|GFLOPs|FLOPs|M|B|K|params|parameters|layers?|heads?|epochs?|steps?)\b))",
        re.I,
    )
    results: list[dict[str, Any]] = []
    seen: set[tuple[str, int]] = set()
    for page_num, text in pages:
        for sent in split_sentences(text):
            for m in metric_pat.finditer(sent):
                disp = clean(m.group(1))
                num_m = re.match(r"(\d+(?:\.\d+)?)", disp)
                if not num_m:
                    continue
                val = float(num_m.group(1))
                if val <= 0 or (disp.lower(), page_num) in seen:
                    continue
                if re.search(r"(?:page|section|fig\.?|table)\s*$", sent[: m.start()], re.I):
                    continue
                seen.add((disp.lower(), page_num))
                unit = re.sub(r"^[\d.\s]+", "", disp).strip().lower()
                is_param = unit in ("layers", "layer", "heads", "head", "epochs", "epoch", "steps", "step", "params", "parameters", "m", "b", "k", "gb", "mb")
                label = short(sent[max(0, m.start() - 40) : m.start()].strip() or sent[:38], 34)
                if len(label) < 4:
                    label = short(sent, 34)
                results.append(
                    {
                        "label": label,
                        "display": disp,
                        "numeric": val,
                        "unit": unit,
                        "kind": "parameter" if is_param else "result",
                        "page": page_num,
                        "detail": sent[:260],
                        "reported": True,
                    }
                )
                if len(results) >= 20:
                    return results
    return results


def extract_datasets_and_baselines(full_text: str) -> tuple[list[str], list[str]]:
    known_datasets = [
        "ImageNet", "CIFAR-10", "CIFAR-100", "MNIST", "COCO", "WMT 2014", "WMT14",
        "WMT", "SQuAD", "GLUE", "SuperGLUE", "MMLU", "GSM8K", "MATH", "HumanEval",
        "WikiText", "Wikipedia", "BookCorpus", "Common Crawl", "JFT-300M", "LAION",
        "Kinetics", "LibriSpeech", "ShapeNet", "ScanNet", "LLFF", "Natural Questions",
        "TriviaQA", "MS MARCO", "BEIR", "AIME", "MATH-500", "SWE-bench", "ALFRED",
        "RT-1", "Open X-Embodiment",
    ]
    known_baselines = [
        "LSTM", "GRU", "RNN", "Seq2Seq", "ResNet", "VGG", "AlexNet", "Inception",
        "EfficientNet", "U-Net", "GAN", "VAE", "PixelCNN", "BERT", "RoBERTa",
        "T5", "GPT-2", "GPT-3", "GPT-4", "Transformer", "ConvS2S", "ByteNet",
        "BM25", "DPR", "BiT", "SRN", "NV", "LLFF", "DQN", "PPO", "SAC", "BC",
    ]
    found_ds = [d for d in known_datasets if re.search(r"\b" + re.escape(d) + r"\b", full_text, re.I)]
    found_bl = [b for b in known_baselines if re.search(r"\b" + re.escape(b) + r"\b", full_text, re.I)]
    return found_ds[:10], found_bl[:10]


def _enrich_figures_metadata(
    figures: list[dict[str, Any]],
    pages: list[tuple[int, str]],
    terms: list[str],
    domain: str,
) -> list[dict[str, Any]]:
    """Enrich every detected figure with surrounding references, subfigures, and component breakdown."""
    full_pages = {pg: txt for pg, txt in pages}
    enriched: list[dict[str, Any]] = []
    for idx, fig in enumerate(figures):
        cap = clean(fig.get("caption") or f"Figure {idx + 1}")
        pg = int(fig.get("page") or 1)
        num_m = re.match(r"^(?:Figure|Fig\.?)\s*(\d+)", cap, re.I)
        fig_num = num_m.group(1) if num_m else str(idx + 1)

        # Find sentences across the paper that explicitly reference Figure N / Fig. N
        ref_sentences = []
        ref_pat = re.compile(rf"\b(?:Figure|Fig\.?)\s*{re.escape(fig_num)}\b", re.I)
        for p_num, p_txt in pages:
            for s in split_sentences(p_txt):
                if ref_pat.search(s) and s[:50] != cap[:50]:
                    ref_sentences.append(s)
                    if len(ref_sentences) >= 3:
                        break
            if len(ref_sentences) >= 3:
                break

        # Detect subfigures (a), (b), (c), (d)
        subfigs = []
        for sm in re.finditer(r"\(([a-d])\)\s*([^.;()]{6,90})", cap, re.I):
            subfigs.append({"label": f"({sm.group(1).lower()})", "description": clean(sm.group(2))})

        # Extract candidate labelled components from caption + references + domain terms
        cand_text = f"{cap} {' '.join(ref_sentences)}"
        comp_terms = extract_top_terms(cand_text, limit=6)
        if len(comp_terms) < 4:
            for t in terms:
                if t not in comp_terms:
                    comp_terms.append(t)
                if len(comp_terms) >= 4:
                    break

        components = []
        for c_idx, cname in enumerate(comp_terms[:5]):
            next_name = comp_terms[c_idx + 1] if c_idx + 1 < len(comp_terms[:5]) else "Output"
            components.append(
                {
                    "id": f"fig{fig_num}-c{c_idx}",
                    "name": cname[:22],
                    "role": ["Input Stage", "Feature Transform", "Core Module", "Aggregation", "Output Head"][c_idx % 5],
                    "what": f"{cname} participates in the flow shown in Figure {fig_num} (p. {pg}).",
                    "why": (ref_sentences[c_idx % len(ref_sentences)] if ref_sentences else cap)[:200],
                    "input": comp_terms[c_idx - 1][:22] if c_idx > 0 else "Raw Input",
                    "output": next_name[:22],
                    "math": f"Transform over {cname} (verify exact symbols on p. {pg})",
                    "next": next_name[:22],
                    "page": pg,
                }
            )

        enriched.append(
            {
                **fig,
                "id": fig.get("id") or f"fig-{fig_num}-p{pg}",
                "number": fig_num,
                "title": short(re.sub(r"^(?:Figure|Fig\.?)\s*\d+[.:—-]?\s*", "", cap, flags=re.I), 64) or f"Figure {fig_num}",
                "caption": cap,
                "page": pg,
                "purpose": ref_sentences[0] if ref_sentences else cap,
                "references": ref_sentences,
                "subfigures": subfigs,
                "components": components,
                "flowDirection": "left-to-right",
                "isGraph": bool(re.search(r"\b(plot|curve|accuracy|loss|epoch|vs\.?|comparison|performance|scaling)\b", cap, re.I)),
                "conclusion": ref_sentences[-1] if ref_sentences else cap,
                "confidence": "high" if ref_sentences else "medium",
            }
        )
    return enriched


def _extract_tables(raw_pdf: bytes | None, pages: list[tuple[int, str]], metrics: list[dict[str, Any]]) -> list[dict[str, Any]]:
    tables: list[dict[str, Any]] = []
    seen_nums = set()

    if raw_pdf is not None and fitz is not None:
        try:
            doc = fitz.open(stream=raw_pdf, filetype="pdf")
            try:
                for p_idx in range(min(doc.page_count, 80)):
                    page = doc[p_idx]
                    pg_txt = pages[p_idx][1] if p_idx < len(pages) else ""
                    cap_m = re.search(r"(Table\s*(\d+)\s*[.:—-]?\s*[^.?!]{8,180}[.?!]?)", pg_txt, re.I)
                    if hasattr(page, "find_tables"):
                        tf = page.find_tables()
                        for t_idx, tbl in enumerate(getattr(tf, "tables", []) or []):
                            rows_raw = tbl.extract() or []
                            cleaned_rows = [[clean(c or "") for c in r] for r in rows_raw if any(clean(c or "") for c in r)]
                            if len(cleaned_rows) < 2 or len(cleaned_rows[0]) < 2:
                                continue
                            t_num = cap_m.group(2) if cap_m else str(len(tables) + 1)
                            if t_num in seen_nums:
                                t_num = f"{t_num}.{t_idx+1}"
                            seen_nums.add(t_num)
                            headers = cleaned_rows[0][:8]
                            body_rows = [r[:8] for r in cleaned_rows[1:12]]
                            tables.append(
                                {
                                    "id": f"table-{t_num}-p{p_idx+1}",
                                    "number": t_num,
                                    "title": clean(cap_m.group(1))[:120] if cap_m else f"Table {t_num} (Page {p_idx+1})",
                                    "caption": clean(cap_m.group(1))[:220] if cap_m else f"Extracted table from page {p_idx+1}.",
                                    "page": p_idx + 1,
                                    "headers": headers,
                                    "rows": body_rows,
                                    "analysis": f"Contains {len(body_rows)} rows across {len(headers)} columns extracted directly from page {p_idx+1}.",
                                    "reported": True,
                                }
                            )
                            if len(tables) >= 8:
                                return tables
            finally:
                doc.close()
        except Exception:
            pass

    # Fallback: detect Table captions from text and pair with extracted metrics from that page
    for pg, txt in pages:
        for m in re.finditer(r"(Table\s*(\d+)\s*[.:—-]?\s*([^.?!]{8,180}[.?!]?))", txt, re.I):
            t_num = m.group(2)
            if t_num in seen_nums:
                continue
            seen_nums.add(t_num)
            pg_metrics = [mt for mt in metrics if mt["page"] == pg][:6]
            rows = [[mt["label"], mt["display"], mt["kind"], f"p. {mt['page']}"] for mt in pg_metrics]
            tables.append(
                {
                    "id": f"table-{t_num}-p{pg}",
                    "number": t_num,
                    "title": clean(m.group(1))[:120],
                    "caption": clean(m.group(1))[:220],
                    "page": pg,
                    "headers": ["Context", "Reported Value", "Category", "Source"],
                    "rows": rows or [["See original table on PDF page", "—", "table", f"p. {pg}"]],
                    "analysis": f"Table {t_num} referenced on page {pg}; verify full cell layout on the original PDF page.",
                    "reported": bool(rows),
                }
            )
            if len(tables) >= 8:
                return tables
    return tables


def parse_paper_structure(
    raw_pdf: bytes | None = None,
    title: str = "",
    paper_dict: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Parse an entire PDF or catalog paper into a rich PaperStructure."""
    pages_data: list[tuple[int, str]] = []
    raw_figures: list[dict[str, Any]] = []
    sections: list[dict[str, Any]] = []
    appendices: list[dict[str, Any]] = []
    needs_ocr = False
    ocr_used = False
    extractor = "catalog"

    if raw_pdf is not None:
        if fitz is not None:
            extractor = "pymupdf"
            doc = fitz.open(stream=raw_pdf, filetype="pdf")
            try:
                meta_title = clean((doc.metadata or {}).get("title") or "")[:160]
                if not title:
                    title = meta_title or "Untitled paper"
                page_count = doc.page_count
                for p_idx in range(min(doc.page_count, 80)):
                    page = doc[p_idx]
                    pw, ph = page.rect.width, page.rect.height
                    blocks = [b for b in page.get_text("blocks") if b[6] == 0 and b[4].strip()]
                    mid = pw * 0.5
                    left_n = sum(1 for b in blocks if b[2] < mid + 25)
                    right_n = sum(1 for b in blocks if b[0] > mid - 25)
                    if left_n >= 2 and right_n >= 2:
                        header = sorted([b for b in blocks if b[1] < ph * 0.14], key=lambda b: (b[1], b[0]))
                        body = [b for b in blocks if b[1] >= ph * 0.14]
                        left = sorted([b for b in body if (b[0] + b[2]) * 0.5 < mid], key=lambda b: b[1])
                        right = sorted([b for b in body if (b[0] + b[2]) * 0.5 >= mid], key=lambda b: b[1])
                        ordered = header + left + right
                    else:
                        ordered = sorted(blocks, key=lambda b: (b[1], b[0]))

                    for b in ordered:
                        line = clean(b[4])
                        if 4 <= len(line) <= 72:
                            m_head = SECTION_HEAD_RE.match(line)
                            if m_head and not re.match(r"^(?:Figure|Fig\.?|Table|Algorithm)\s+\d+", line, re.I):
                                sec_key = _classify_section_key(line)
                                entry = {
                                    "id": f"sec-{len(sections)+1}-p{p_idx+1}",
                                    "key": sec_key,
                                    "heading": line,
                                    "page": p_idx + 1,
                                    "level": 2 if (m_head.group(1) and "." in m_head.group(1).strip(".")) else 1,
                                }
                                if sec_key == "appendix" or (m_head.group(2) is not None):
                                    appendices.append(entry)
                                else:
                                    sections.append(entry)
                        if re.match(r"^(?:Figure|Fig\.?)\s*\d+[.:—-]", line, re.I) and len(raw_figures) < 12:
                            raw_figures.append({"page": p_idx + 1, "caption": line[:260]})

                    page_text = clean(" ".join(b[4] for b in ordered))[:30000]
                    pages_data.append((p_idx + 1, page_text))

                # Scanned PDF check & optional OCR when tesseract is installed
                total_chars = sum(len(t) for _, t in pages_data)
                if total_chars < 220 and page_count > 0:
                    if ocr_available():
                        ocr_pages = []
                        for p_idx in range(min(page_count, 25)):
                            tp = doc[p_idx].get_textpage_ocr(flags=0, full=True)
                            ocr_pages.append((p_idx + 1, clean(doc[p_idx].get_text(textpage=tp))))
                        pages_data = ocr_pages
                        ocr_used = True
                        extractor = "pymupdf-ocr"
                    else:
                        needs_ocr = True
            finally:
                doc.close()
        else:
            extractor = "pypdf"
            reader = PdfReader(io.BytesIO(raw_pdf))
            page_count = len(reader.pages)
            meta_title = clean(str((reader.metadata or {}).get("/Title") or ""))[:160]
            if not title:
                title = meta_title or "Untitled paper"
            for p_idx, page in enumerate(reader.pages[:80]):
                txt = clean(page.extract_text() or "")[:30000]
                pages_data.append((p_idx + 1, txt))
                for m in re.finditer(r"((?:Figure|Fig\.?)\s*\d+[.:—-]\s*[^.?!]{12,200}[.?!]?)", txt, re.I):
                    if len(raw_figures) < 12:
                        raw_figures.append({"page": p_idx + 1, "caption": clean(m.group(1))[:260]})
            if sum(len(t) for _, t in pages_data) < 220:
                needs_ocr = True
    elif paper_dict is not None:
        title = title or paper_dict.get("title") or "Untitled paper"
        notes = paper_dict.get("notes") or []
        by_page: dict[int, list[str]] = {}
        for n in notes:
            pg = int(n.get("page") or 1)
            by_page.setdefault(pg, []).append(clean(n.get("text") or ""))
            ref = clean(n.get("ref") or "")
            if ref and not any(s["heading"] == ref for s in sections):
                sections.append({"id": f"sec-{len(sections)+1}-p{pg}", "key": _classify_section_key(ref), "heading": ref, "page": pg, "level": 1})
        for pg in sorted(by_page):
            pages_data.append((pg, " ".join(by_page[pg])))
        raw_figures = list(paper_dict.get("figures") or [])
        page_count = max(by_page.keys(), default=1)
        extractor = paper_dict.get("extractor") or ("catalog" if not paper_dict.get("private") else "cached-notes")
    else:
        raise ValueError("Provide either raw_pdf or paper_dict")

    # Merge any existing stored figures with newly discovered captions
    if paper_dict and paper_dict.get("figures"):
        by_pg_cap = {(f.get("page"), f.get("caption", "")[:30]): f for f in raw_figures}
        for existing_fig in paper_dict["figures"]:
            sig = (existing_fig.get("page"), (existing_fig.get("caption") or "")[:30])
            if sig in by_pg_cap:
                by_pg_cap[sig].update({k: v for k, v in existing_fig.items() if v})
            else:
                raw_figures.append(existing_fig)

    full_text = "\n".join(txt for _, txt in pages_data)
    buckets: dict[str, list[dict[str, Any]]] = {
        "introduction": [],
        "background": [],
        "method": [],
        "math": [],
        "experiments": [],
        "results": [],
        "limitations": [],
        "conclusion": [],
    }

    if paper_dict and paper_dict.get("notes"):
        label_map = {
            "Overview": "introduction",
            "Idea": "introduction",
            "Approach": "method",
            "Method": "method",
            "Technical detail": "math",
            "Data": "experiments",
            "Compute": "experiments",
            "Findings": "results",
            "Results": "results",
            "Caveats": "limitations",
            "Limitations": "limitations",
        }
        for n in paper_dict["notes"]:
            pg = int(n.get("page") or 1)
            txt = clean(n.get("text") or "")
            if len(txt) < 20:
                continue
            target = label_map.get(n.get("label", ""), _classify_sentence_bucket(txt))
            buckets.setdefault(target, []).append({"page": pg, "text": txt, "ref": n.get("ref") or f"p. {pg}"})

    for pg, txt in pages_data:
        for sent in split_sentences(txt):
            b = _classify_sentence_bucket(sent)
            if len(buckets[b]) < 40 and not any(ex["text"][:60] == sent[:60] for ex in buckets[b]):
                buckets[b].append({"page": pg, "text": sent, "ref": f"p. {pg}"})

    domain, domain_scores = detect_domain(f"{title} {full_text[:25000]}")
    terms = extract_top_terms(f"{title} {full_text[:35000]}", limit=16) or [
        "Input", "Encoder", "Mechanism", "Objective", "Evaluation", "Output"
    ]
    equations = extract_equations(pages_data)
    algorithms = extract_algorithms(pages_data)
    metrics = extract_metrics_detailed(pages_data)
    datasets, baselines = extract_datasets_and_baselines(full_text)
    figures = _enrich_figures_metadata(raw_figures[:10], pages_data, terms, domain)
    tables = _extract_tables(raw_pdf, pages_data, metrics)

    # Deduplicate section headings
    dedup_secs = []
    seen_sec = set()
    for s in sections:
        k = (s["heading"].lower(), s["page"])
        if k not in seen_sec:
            seen_sec.add(k)
            dedup_secs.append(s)

    source_hash = hashlib.sha256(
        (raw_pdf[:65536] if raw_pdf else json.dumps(paper_dict, sort_keys=True)[:65536].encode("utf-8"))
    ).hexdigest()[:16]

    return {
        "title": title,
        "pageCount": page_count,
        "extractor": extractor,
        "needsOcr": needs_ocr,
        "ocrUsed": ocr_used,
        "ocrAvailable": ocr_available(),
        "sourceHash": source_hash,
        "domain": domain,
        "domainLabel": DOMAIN_LABELS.get(domain, "Research Mechanism"),
        "domainScores": domain_scores,
        "terms": terms,
        "buckets": buckets,
        "sections": dedup_secs[:30],
        "appendices": appendices[:10],
        "equations": equations,
        "algorithms": algorithms,
        "tables": tables,
        "metrics": metrics,
        "datasets": datasets,
        "baselines": baselines,
        "figures": figures,
    }

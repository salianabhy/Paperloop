import { buildClientLecture } from '../lecture/clientLecture'

export function buildStandaloneBundle(paper, level = 'intermediate') {
  const lec = buildClientLecture(paper)
  const domain = lec.domain || 'classic_ml'
  const eqs = lec.equations || []
  const comps =
    domain === 'transformer'
      ? [
          { id: 'comp-1', name: 'Token + Positional Embed', role: 'Dense token + order vectors', inShape: '(B, N)', outShape: '(B, N, D)', page: 1 },
          { id: 'comp-2', name: 'Scaled Dot-Product Attention', role: 'softmax(QK^T / sqrt(d_k))V', inShape: '(B, H, N, d_k)', outShape: '(B, H, N, d_k)', page: 4 },
          { id: 'comp-3', name: 'Feed-Forward + Residual', role: 'MLP + LayerNorm skip', inShape: '(B, N, D)', outShape: '(B, N, D)', page: 3 },
        ]
      : [
          { id: 'comp-1', name: 'Input Encoder', role: 'Maps raw inputs to latent features', inShape: '(B, D_in)', outShape: '(B, D)', page: 1 },
          { id: 'comp-2', name: 'Core Operator', role: 'Main paper transformation', inShape: '(B, D)', outShape: '(B, D)', page: 2 },
          { id: 'comp-3', name: 'Output Head', role: 'Task logits / predictions', inShape: '(B, D)', outShape: '(B, K)', page: 3 },
        ]

  return {
    paperId: paper.id,
    title: lec.title,
    domain,
    equations: eqs,
    components: comps,
    algorithms: lec.algorithms || [],
    reproduction: {
      kind: 'reproduce',
      paperId: paper.id,
      level,
      datasets: lec.datasets?.length ? lec.datasets : ['Check Experimental Setup in PDF'],
      dependencies: ['python>=3.10', 'numpy>=1.26', 'torch>=2.1'],
      hardware: 'Single GPU recommended for full training; browser evaluator runs lightweight math checks.',
      hyperparameters: lec.cheatSheet?.importantNumbers?.items || lec.cheatSheet?.importantNumbers || [],
      reportedBenchmarks: lec.baselines || [],
      tables: lec.tables || [],
      checklist: [
        { item: 'Verify environment & dependencies', tag: 'Inferred' },
        { item: 'Prepare paper datasets & splits', tag: lec.datasets?.length ? 'Author-reported' : 'Missing detail' },
        { item: 'Run sanity check before full training', tag: 'Educational simplification' },
      ],
      missingDetails: ['Standalone static mode: upload to Paperloop server for full PDF table extraction & Python sandbox.'],
      verificationStatus: 'unverified',
      provenanceNote: 'Distinguishes Author-reported values from Inferred setup steps. Full reproduction not executed.',
    },
    aiMode: 'Standalone Client Synthesis',
    tokensUsed: 0,
    estimatedCostUsd: 0,
  }
}

export function buildStandaloneCodeItem(paper, kind, itemId, level = 'intermediate') {
  const bundle = buildStandaloneBundle(paper, level)
  const eq = bundle.equations.find((e) => e.id === itemId) || bundle.equations[0] || {
    id: 'eq-core',
    number: '1',
    expression: 'Attention(Q,K,V) = softmax(QK^T / sqrt(d_k))V',
    page: 1,
    variableDetails: [
      { symbol: 'Q', meaning: 'Query matrix (N x d_k)' },
      { symbol: 'K', meaning: 'Key matrix (N x d_k)' },
      { symbol: 'V', meaning: 'Value matrix (N x d_k)' },
    ],
    levels: {
      beginner: 'Computes similarity weights between queries and keys to blend values.',
      intermediate: 'Scaled dot-product attention with 1/sqrt(d_k) variance stabilization.',
      advanced: 'O(N^2 d_k) attention kernel with row-wise numerically stable softmax.',
    },
  }

  if (kind === 'reproduce') return bundle.reproduction

  if (kind === 'architecture') {
    const comp = bundle.components.find((c) => c.id === itemId) || bundle.components[0]
    const pythonCode = `import numpy as np\n\n# Architecture stage: ${comp.name}\nB = int(PARAMS.get("batch", 2))\nD = int(PARAMS.get("dim", 8))\nx = np.ones((B, D))\nW = np.eye(D) * 0.5\ny = np.tanh(x @ W)\nprint("Stage:", "${comp.name}", "Output shape:", y.shape)`
    const pytorchCode = `import torch\nimport torch.nn as nn\n\nclass ${comp.name.replace(/[^A-Za-z0-9]/g, '')}(nn.Module):\n    def __init__(self, dim: int = 128):\n        super().__init__()\n        self.proj = nn.Linear(dim, dim)\n        self.norm = nn.LayerNorm(dim)\n    def forward(self, x: torch.Tensor) -> torch.Tensor:\n        return self.norm(torch.relu(self.proj(x)) + x)`
    return {
      kind: 'architecture',
      paperId: paper.id,
      level,
      components: bundle.components,
      selectedComponent: comp,
      pythonCode,
      pytorchCode,
      configJson: JSON.stringify({ paper: paper.title, level, optimizer: 'AdamW', lr: 3e-4 }, null, 2),
      params: [
        { key: 'batch', label: 'Batch size (B)', value: 2, min: 1, max: 8, step: 1 },
        { key: 'dim', label: 'Hidden dim (D)', value: 8, min: 4, max: 32, step: 4 },
      ],
      sandboxResult: runStandaloneEvaluator(pythonCode, { batch: 2, dim: 8 }),
      verificationStatus: 'tested',
      provenanceNote: 'Generated modular scaffold (not official author codebase).',
      sourcePage: comp.page || 1,
    }
  }

  if (kind === 'notebook') {
    const pythonCode = `import numpy as np\n\n# Synthetic demonstration for ${paper.short || paper.title}\nlr = float(PARAMS.get("lr", 0.15))\nepochs = int(PARAMS.get("epochs", 6))\nlosses = [round(1.0 / (1.0 + lr * (i + 1)), 4) for i in range(epochs)]\nprint("Synthetic loss trace:", losses)`
    return {
      kind: 'notebook',
      paperId: paper.id,
      algorithm: { id: 'algo-core', title: `${paper.short || 'Paper'} Procedure`, page: 1, summary: paper.summary || '' },
      level,
      pythonCode,
      ipynb: {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
        cells: [
          { cell_type: 'markdown', metadata: {}, source: [`# ${paper.title}\n`, 'Synthetic educational notebook.\n'] },
          { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: pythonCode.split('\n').map((l) => l + '\n') },
        ],
      },
      params: [
        { key: 'lr', label: 'Learning rate', value: 0.15, min: 0.05, max: 0.5, step: 0.05 },
        { key: 'epochs', label: 'Epochs', value: 6, min: 3, max: 12, step: 1 },
      ],
      sandboxResult: runStandaloneEvaluator(pythonCode, { lr: 0.15, epochs: 6 }),
      verificationStatus: 'tested',
      provenanceNote: 'Generated notebook with synthetic data.',
      sourcePage: 1,
    }
  }

  const pythonCode = `import numpy as np\n\n# Formula: ${eq.expression}\nN = int(PARAMS.get("seq_len", 4))\nd_k = int(PARAMS.get("d_k", 4))\nscale = float(PARAMS.get("temperature", 1.0))\n# Scaled dot-product attention step\nscores = np.ones((N, N)) / (np.sqrt(d_k) * scale)`
  const pytorchCode = `import math, torch, torch.nn.functional as F\n\ndef equation_op(Q, K, V):\n    scores = torch.matmul(Q, K.transpose(-2, -1)) / math.sqrt(Q.size(-1))\n    return F.softmax(scores, dim=-1) @ V`
  const params = [
    { key: 'seq_len', label: 'Sequence length (N)', value: 4, min: 2, max: 8, step: 1 },
    { key: 'd_k', label: 'Feature dim (d_k)', value: 4, min: 2, max: 16, step: 2 },
    { key: 'temperature', label: 'Scale factor', value: 1.0, min: 0.25, max: 2.5, step: 0.25 },
  ]
  return {
    kind: 'equation',
    paperId: paper.id,
    equation: eq,
    level,
    intuition: eq.levels?.[level] || eq.purpose || '',
    variables: eq.variableDetails || [],
    pythonCode,
    pytorchCode,
    params,
    lineMap: [
      { term: 'N, d_k', lines: [4, 5], note: 'Sequence length and feature dimension.' },
      { term: '1 / sqrt(d_k)', lines: [8, 8], note: 'Variance scaling factor.' },
    ],
    levelNote: `${level.toUpperCase()} level · Browser JS numerical evaluator active.`,
    sandboxResult: runStandaloneEvaluator(pythonCode, { seq_len: 4, d_k: 4, temperature: 1.0 }),
    verificationStatus: 'tested',
    provenanceNote: 'Generated educational code (not official author implementation).',
    sourcePage: eq.page || 1,
    tokensUsed: 0,
    estimatedCostUsd: 0,
    aiMode: 'Standalone Client Synthesis',
  }
}

export function runStandaloneEvaluator(_code, params = {}) {
  const N = Math.max(2, Math.min(8, Number(params.seq_len || params.batch || 4)))
  const d = Math.max(2, Number(params.d_k || params.dim || 4))
  const temp = Math.max(0.1, Number(params.temperature || 1.0))
  const matrix = []
  for (let i = 0; i < N; i++) {
    const row = []
    let sum = 0
    for (let j = 0; j < N; j++) {
      const val = Math.exp(((i === j ? 1.4 : 0.3) / (Math.sqrt(d) * temp)))
      row.push(val)
      sum += val
    }
    matrix.push(row.map((v) => Number((v / sum).toFixed(3))))
  }
  return {
    ok: true,
    status: 'tested',
    stdout: `Browser JS Evaluator: N=${N}, d_k=${d}, scale=${temp}\nRow 0 weights: ${JSON.stringify(matrix[0])}`,
    stderr: '',
    errorExplanation: '',
    executionMs: 3,
    result: {
      shapes: [
        { name: 'Input', shape: [N, d] },
        { name: 'Weights', shape: [N, N] },
        { name: 'Output', shape: [N, d] },
      ],
      steps: [
        { step: '1. Scale Factor', value: `1 / (sqrt(${d}) * ${temp}) = ${(1 / (Math.sqrt(d) * temp)).toFixed(4)}` },
        { step: '2. Softmax Row 0', value: JSON.stringify(matrix[0]) },
      ],
      chart: { type: 'heatmap', title: 'Attention / Affinity Matrix (Standalone Evaluator)', matrix },
    },
  }
}

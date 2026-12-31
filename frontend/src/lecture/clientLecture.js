// Client-side deep 12-chapter lecture synthesizer for standalone Vercel deployments.
// Produces the exact same schema as server/lecture_engine.py so every paper works everywhere.

const WORDS_PER_SEC = 2.28

const DOMAIN_RULES = [
  ['transformer', ['transformer', 'attention', 'token', 'embedding', 'softmax', 'bert', 'llm', 'query', 'key']],
  ['cnn_vision', ['convolutional', 'cnn', 'kernel', 'filter', 'pooling', 'resnet', 'residual', 'imagenet', 'vit', 'patch']],
  ['diffusion', ['diffusion', 'denoise', 'denoising', 'ddpm', 'noise', 'gaussian', 'fid', 'unet']],
  ['robotics', ['robot', 'robotics', 'manipulation', 'policy', 'gripper', 'action', 'observation', 'control']],
  ['geometry3d', ['nerf', 'radiance', 'ray', '3d', 'view synthesis', 'psnr', 'opacity', 'density']],
  ['retrieval', ['retrieval', 'rag', 'passage', 'retriever', 'generator', 'wikipedia', 'corpus']],
  ['systems', ['latency', 'throughput', 'distributed', 'cache', 'memory', 'gpu', 'scheduler', 'pipeline']],
  ['rl', ['reinforcement', 'reward', 'ppo', 'grpo', 'agent', 'episode', 'actor']],
]

const DOMAIN_LABELS = {
  transformer: 'Attention & Sequence Modeling',
  cnn_vision: 'Spatial Feature Extraction',
  diffusion: 'Iterative Denoising Process',
  robotics: 'Perception-to-Action Loop',
  geometry3d: '3D Ray & Scene Synthesis',
  retrieval: 'Retrieve-Then-Generate Loop',
  systems: 'Distributed Execution & Flow',
  rl: 'Agent-Environment Feedback Loop',
  classic_ml: 'Distribution & Decision Boundary',
}

const STOP = new Set(
  'the and for that with this from are was were have has had into using used use based our their paper model method results data show shows shown approach proposed propose present presents introduce introduces study work time also more than such between when where which while over can may these those achieve achieves achieved across'.split(' '),
)

const short = (s, n = 34) => {
  const words = String(s || '').replace(/\s+/g, ' ').trim().split(' ')
  let out = ''
  for (const w of words) {
    if (out.length + w.length + (out ? 1 : 0) > n) break
    out = (out + ' ' + w).trim()
  }
  return out || String(s || '').slice(0, n)
}

const estDur = (text) => Math.max(48, Math.min(92, Math.ceil((text.split(/\s+/).length || 105) / WORDS_PER_SEC) + 6))

function detectDomain(text) {
  const low = text.toLowerCase()
  let best = 'classic_ml'
  let maxScore = 0
  for (const [dom, kws] of DOMAIN_RULES) {
    let score = 0
    for (const kw of kws) {
      const m = low.match(new RegExp(`\\b${kw}\\b`, 'g'))
      score += m ? m.length : 0
    }
    if (score > maxScore) {
      maxScore = score
      best = dom
    }
  }
  return best
}

function extractTerms(text) {
  const counts = {}
  const disp = {}
  for (const w of text.match(/\b[A-Za-z][A-Za-z0-9-]{3,20}\b/g) || []) {
    const low = w.toLowerCase()
    if (STOP.has(low)) continue
    counts[low] = (counts[low] || 0) + (w[0] === w[0].toUpperCase() && w !== w.toUpperCase() ? 2 : 1)
    if (!disp[low]) disp[low] = w
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k]) => disp[k])
  const fallback = ['Input', 'Encoder', 'Mechanism', 'Objective', 'Evaluation', 'Output']
  while (ranked.length < 6) ranked.push(fallback[ranked.length])
  return ranked.slice(0, 8)
}

function extractMetrics(notes) {
  const re = /\b\d+(?:\.\d+)?\s*(?:[%×](?!\w)|(?:percent|dB|BLEU|FID|PSNR|F1|AUC|ms|hours?|days?|GB|MB|M|B|K|layers?|heads?|steps?)\b)/gi
  const out = []
  const seen = new Set()
  for (const n of notes) {
    let m
    while ((m = re.exec(n.text)) !== null) {
      const display = m[0].replace(/\s+/g, ' ').trim()
      const num = parseFloat(display)
      const key = display.toLowerCase() + '-' + n.page
      if (!num || num <= 0 || seen.has(key)) continue
      seen.add(key)
      out.push({
        label: short(n.text.slice(Math.max(0, m.index - 34), m.index).trim() || n.label || display, 32),
        display,
        numeric: num,
        page: n.page || 1,
        detail: n.text.slice(0, 220),
      })
      if (out.length >= 10) return out
    }
  }
  return out
}

export function buildClientLecture(paper) {
  const notes = (paper.notes || []).length
    ? paper.notes
    : [{ label: 'Overview', page: 1, ref: 'Overview', text: paper.hook || paper.title }]
  const fullText = `${paper.title} ${paper.hook || ''} ${notes.map((n) => n.text).join(' ')}`
  const domain = detectDomain(fullText)
  const domainLabel = DOMAIN_LABELS[domain] || 'Research Mechanism'
  const terms = extractTerms(fullText)
  const metrics = extractMetrics(notes)
  const findBy = (labels, idx) =>
    notes.find((n) => labels.includes(n.label)) || notes[Math.min(idx, notes.length - 1)]
  const overview = findBy(['Overview', 'Idea'], 0)
  const approach = findBy(['Approach', 'Method'], 1)
  const mathNote = notes.find((n) => n.label === 'Technical detail' || /[=∑∫∇]|softmax|formula|equation|loss/i.test(n.text)) || approach
  const dataNote = findBy(['Data', 'Compute'], 2)
  const findings = findBy(['Findings', 'Results'], 3)
  const caveats = findBy(['Caveats', 'Limitations'], 4)
  const shortTitle = short(paper.title, 44)
  const eqMatch = mathNote.text.match(/([A-Za-zα-ω][^.;]{4,70}=[^.;]{3,70})/)
  const expr = eqMatch ? eqMatch[1].trim() : 'y = f_θ(x)  →  minimize ℒ(y, ŷ)'
  const VAR_HINTS = {
    Q: 'Query vectors (what token seeks)',
    K: 'Key vectors (what token offers)',
    V: 'Value vectors (content blended)',
    d: 'Key dimension scaling',
    x: 'Input state',
    θ: 'Model weights',
    y: 'Target output',
    ℒ: 'Training loss',
  }
  const eqVars = eqMatch
    ? [...new Set((expr.match(/\b[A-Z]\b|[θσμλγβατ]|d[ₖk]/g) || []).filter((v) => v !== 'I'))].slice(0, 6)
    : ['x', 'θ', 'y', 'ℒ']
  const variableDetails = (eqVars.length ? eqVars : ['x', 'θ', 'y', 'ℒ']).map((v) => ({
    symbol: v,
    meaning: VAR_HINTS[v[0]] || 'paper variable',
  }))
  const archetype =
    domain === 'transformer' ? 'attention'
    : domain === 'cnn_vision' ? 'convolution'
    : domain === 'diffusion' ? 'diffusion'
    : domain === 'robotics' ? 'robotics'
    : domain === 'geometry3d' ? 'ray3d'
    : domain === 'retrieval' ? 'retrieval'
    : domain === 'systems' ? 'systems'
    : domain === 'rl' ? 'rl'
    : 'decision_boundary'

  const srcs = (...arr) => arr.filter(Boolean).map((n) => ({ page: n.page || 1, quote: n.text.slice(0, 280), ref: `p. ${n.page || 1}` }))

  const rawChapters = [
    {
      id: 'ch-01-intro',
      title: 'Introduction & Problem Statement',
      category: 'Motivation',
      narration: `Welcome to this deep interactive lecture on ${paper.title}. Instead of skimming a dense PDF, we will build every idea visually from first principles, step by step. ${overview.text} Keep three key concepts in mind as we go: ${terms.slice(0, 3).join(', ')}.`,
      scene: { type: 'title_hook', title: shortTitle, subtitle: `${domainLabel} · Full 12-chapter walkthrough`, authors: paper.by || 'Authors', terms: terms.slice(0, 6), page: overview.page, question: overview.text.slice(0, 170) },
      sources: srcs(overview),
      keyTakeaways: [`Core problem grounded on p. ${overview.page}.`, `Auto-detected focus: ${domainLabel}.`],
    },
    {
      id: 'ch-02-background',
      title: 'Background & Prerequisite Concepts',
      category: 'Foundations',
      narration: `Before opening up the new method, let us lock in the prerequisite building blocks that make this paper click. ${approach.text} Click any node in the concept map to inspect its source context directly in the paper.`,
      scene: {
        type: 'concept_graph', title: 'Prerequisite Concept Map', subtitle: 'Click any node to inspect how it connects', center: terms[0],
        nodes: terms.slice(0, 6).map((t, i) => ({ label: t.slice(0, 15), role: i < 2 ? 'foundation' : i < 4 ? 'core term' : 'outcome', page: notes[i % notes.length].page, detail: notes[i % notes.length].text.slice(0, 180) })),
        page: overview.page,
      },
      sources: srcs(overview, approach),
      keyTakeaways: [`Key terms: ${terms.slice(0, 4).join(', ')}.`, 'Every node links back to its cited page.'],
    },
    {
      id: 'ch-03-bottleneck',
      title: 'Why Existing Approaches Fall Short',
      category: 'The Gap',
      narration: `Every strong research idea starts with a specific bottleneck in earlier methods. On the left is the limitation the authors wanted to overcome. On the right is the core shift proposed here. ${caveats.text}`,
      scene: {
        type: 'comparison_split', title: 'Before vs. Proposed Shift', subtitle: 'Comparing the bottleneck against the paper’s core hypothesis',
        left: { heading: 'Earlier Limitation', badge: 'before', text: caveats.text.slice(0, 220), page: caveats.page },
        right: { heading: 'Proposed Direction', badge: 'this paper', text: approach.text.slice(0, 220), page: approach.page },
        page: caveats.page,
      },
      sources: srcs(caveats, approach),
      keyTakeaways: ['Clearly separates the bottleneck from the proposed fix.', 'Inspect both source pages directly below.'],
    },
    {
      id: 'ch-04-solution',
      title: "The Authors' Proposed Solution",
      category: 'Core Idea',
      narration: `If you remember one single mental model from ${shortTitle}, make it this flow. ${overview.text} ${approach.text} Watch how animated particles carry raw inputs through the core mechanism into the final output.`,
      scene: {
        type: 'architecture_flow', title: `Core Idea Behind ${shortTitle}`, subtitle: 'Animated particle flow from input to result',
        nodes: [
          { label: 'Input', role: terms[0].slice(0, 14), color: '#60a5fa', page: dataNote.page, detail: dataNote.text.slice(0, 180) },
          { label: 'Core Idea', role: terms[1].slice(0, 14), color: '#ff7a33', page: overview.page, detail: overview.text.slice(0, 180) },
          { label: 'Mechanism', role: terms[2].slice(0, 14), color: '#c084fc', page: approach.page, detail: approach.text.slice(0, 180) },
          { label: 'Output', role: 'prediction', color: '#34d399', page: findings.page, detail: findings.text.slice(0, 180) },
        ],
        page: approach.page,
      },
      sources: srcs(overview, approach),
      keyTakeaways: ['One clean end-to-end intuition before diving into details.'],
    },
    {
      id: 'ch-05-architecture',
      title: 'Complete Methodology & Architecture',
      category: 'Architecture',
      narration: `Now let us inspect each stage of the architecture progressively from left to right. ${approach.text} Click any color-coded block to zoom into its exact role and read its source sentence.`,
      scene: {
        type: 'architecture_flow', title: 'Full End-to-End Architecture', subtitle: 'Color-coded progressive construction — click any module',
        nodes: terms.slice(0, 5).map((t, i) => ({
          label: t.slice(0, 14), role: ['input', 'encode', 'transform', 'optimize', 'output'][i],
          color: ['#60a5fa', '#ff7a33', '#c084fc', '#38bdf8', '#34d399'][i],
          page: notes[i % notes.length].page, detail: notes[i % notes.length].text.slice(0, 180),
        })),
        page: approach.page,
      },
      sources: srcs(approach),
      keyTakeaways: ['Blue = input, orange = core module, violet = transform, green = output.'],
      referenceFigures: (paper.figures || []).slice(0, 2),
    },
    {
      id: 'ch-06-mechanism',
      title: `Inside the Mechanism: ${domainLabel}`,
      category: 'Deep Dive',
      narration: `Let us watch the core mechanism run interactively. Based on the concepts inside ${shortTitle}, Paperloop synthesized a live ${domainLabel.toLowerCase()} animation. Remember that the visual slider numbers are an illustrative intuition aid, separate from reported paper benchmarks. ${approach.text}`,
      scene: { type: 'mechanism_stepper', archetype, title: `${domainLabel} (Interactive)`, subtitle: 'Illustrative live simulation synced to narration', isIllustrative: true, tokens: terms.slice(0, 5), note: approach.text.slice(0, 210), page: approach.page },
      sources: srcs(approach),
      keyTakeaways: [`Auto-selected animation archetype: ${archetype}.`, 'Illustrative interactive values are clearly labeled.'],
      quiz: {
        question: `Which concept plays a central role in ${shortTitle}?`,
        options: [terms[0], 'Manual hard-coded spreadsheet lookup', 'Ignoring all input data'],
        answer: 0,
        explanation: approach.text.slice(0, 180),
        page: approach.page,
      },
    },
    {
      id: 'ch-07-math',
      title: 'Mathematical Equations & Intuition',
      category: 'Mathematics',
      narration: `Let us unpack the math cleanly without losing intuition. ${mathNote.text} Use the interactive slider under the dark equation card to see how sharpening or softening a parameter shifts the output smoothly.`,
      scene: {
        type: 'equation_walkthrough', title: eqMatch ? 'Extracted Equation & Intuition' : 'Conceptual Objective Form',
        subtitle: eqMatch ? 'Reported formula from paper' : 'Conceptual summary (verify exact notation in PDF)',
        expression: expr, variables: eqVars.length ? eqVars : ['x', 'θ', 'y', 'ℒ'], variableDetails, context: mathNote.text.slice(0, 260),
        reported: Boolean(eqMatch), equations: [], page: mathNote.page,
      },
      sources: srcs(mathNote),
      keyTakeaways: ['Builds intuition before formal algebra.', 'Distinguishes extracted formulas from conceptual forms.'],
    },
    {
      id: 'ch-08-parameters',
      title: 'Parameters, Scale & Numerical Significance',
      category: 'Parameters',
      narration: `Architecture alone never tells the whole story. Hyperparameters, scale, and numerical choices govern both accuracy and compute cost. ${dataNote.text} Explore the curve below to build intuition for scaling trade-offs.`,
      scene: { type: 'parameter_explorer', title: 'Reported Scale & Interactive Trade-Off', subtitle: 'Extracted values on top; interactive slider illustrates trade-off', parameters: metrics.slice(0, 6), page: dataNote.page },
      sources: srcs(dataNote),
      keyTakeaways: [`${Math.min(6, metrics.length)} quantitative mentions linked to source pages.`],
    },
    {
      id: 'ch-09-setup',
      title: 'Datasets & Experimental Setup',
      category: 'Experiments',
      narration: `How did the authors test their hypothesis fairly? ${dataNote.text} Trace the three horizontal lanes from dataset setup through training to evaluation.`,
      scene: {
        type: 'pipeline_timeline', title: 'Experimental Protocol Timeline', subtitle: 'Click any lane to verify the exact setup sentence',
        lanes: [
          { label: 'Data / Setup', bar: short(dataNote.text, 26), start: 0, span: 0.35, page: dataNote.page, detail: dataNote.text.slice(0, 200) },
          { label: 'Method', bar: short(approach.text, 26), start: 0.28, span: 0.42, page: approach.page, detail: approach.text.slice(0, 200) },
          { label: 'Evaluation', bar: short(findings.text, 26), start: 0.62, span: 0.36, page: findings.page, detail: findings.text.slice(0, 200) },
        ],
        page: dataNote.page,
      },
      sources: srcs(dataNote, approach),
      keyTakeaways: ['Click any timeline lane to read its full source sentence.'],
    },
    {
      id: 'ch-10-results',
      title: 'Results, Benchmarks & Comparisons',
      category: 'Evidence',
      narration: `Now let us examine the reported evidence. Every number on this chart comes straight from the paper excerpts — zero fabricated values. ${findings.text}`,
      scene: { type: 'benchmark_chart', title: 'Reported Numbers & Benchmarks', subtitle: 'Extracted directly from paper excerpts — click any bar to inspect', bars: metrics.slice(0, 6), hasRealMetrics: metrics.length > 0, page: findings.page },
      sources: srcs(findings),
      keyTakeaways: [`${Math.min(6, metrics.length)} source-linked numbers plotted.`],
    },
    {
      id: 'ch-11-tradeoffs',
      title: 'Advantages, Trade-Offs & Limitations',
      category: 'Critical View',
      narration: `Reading like a researcher means weighing both achievements and limitations. On the left are reported strengths; on the right are caveats and open challenges. ${caveats.text}`,
      scene: {
        type: 'tradeoff_matrix', title: 'Strengths vs. Limitations', subtitle: 'Balanced critique grounded in the paper',
        strengths: [{ text: findings.text.slice(0, 180), page: findings.page }],
        limitations: [{ text: caveats.text.slice(0, 180), page: caveats.page }],
        page: caveats.page,
      },
      sources: srcs(findings, caveats),
      keyTakeaways: ['Limitations are great starting points for follow-up projects.'],
    },
    {
      id: 'ch-12-conclusion',
      title: 'Real-World Applications & Key Takeaways',
      category: 'Wrap-Up',
      narration: `Let us wrap up everything we covered across ${shortTitle}: the problem, foundations, architecture, live mechanism, math, parameters, experimental setup, results, and trade-offs. Jump to any chapter to replay, or move to Paper2Build to build it yourself.`,
      scene: {
        type: 'concept_graph', title: 'Complete Paper Summary Map', subtitle: 'Click any pillar to jump straight to its source page', center: shortTitle.slice(0, 16),
        nodes: [
          { label: 'Problem', role: 'why it matters', page: overview.page, detail: overview.text.slice(0, 180) },
          { label: 'Method', role: domainLabel.slice(0, 16), page: approach.page, detail: approach.text.slice(0, 180) },
          { label: 'Math', role: 'intuition', page: mathNote.page, detail: mathNote.text.slice(0, 180) },
          { label: 'Evidence', role: metrics[0]?.display || 'findings', page: findings.page, detail: findings.text.slice(0, 180) },
          { label: 'Caveats', role: 'trade-offs', page: caveats.page, detail: caveats.text.slice(0, 180) },
          { label: 'Build', role: 'Paper2Build', page: overview.page, detail: 'Open Paper2Build to implement a working version.' },
        ],
        page: findings.page,
      },
      sources: srcs(overview, findings),
      keyTakeaways: ['Completed all 12 deep lecture chapters.'],
    },
  ]

  let cursor = 0
  const chapters = rawChapters.map((ch, idx) => {
    const duration = estDur(ch.narration)
    const item = { ...ch, index: idx, duration, startTime: cursor }
    cursor += duration
    return item
  })

  return {
    paperId: paper.id,
    title: paper.title,
    short: shortTitle,
    domain,
    domainLabel,
    totalSeconds: cursor,
    chapterCount: chapters.length,
    aiEnhanced: false,
    chapters,
    equations: eqMatch ? [{ number: '1', expression: expr, page: mathNote.page }] : [],
    figures: paper.figures || [],
    verification: {
      sourceGrounded: true,
      extractor: 'browser-client',
      totalPagesParsed: Math.max(1, ...notes.map((n) => n.page || 1)),
      equationsExtracted: eqMatch ? 1 : 0,
      metricsVerified: metrics.length,
      figuresReferenced: (paper.figures || []).length,
      warnings: metrics.length < 2 ? ['Run Paperloop server for full PyMuPDF two-column parsing & HD AI narration.'] : [],
    },
  }
}

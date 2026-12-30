// Local-only PDF companion. Files are stored separately from small profile data.
import script from 'pdfjs-dist/build/pdf.worker.min.mjs?raw'
const openDB = () =>
  new Promise((resolve, reject) => {
    const conn = indexedDB.open('paperloop.pdf', 1)
    conn.onupgradeneeded = () => conn.result.createObjectStore('docs', { keyPath: 'id' })
    conn.onsuccess = () => resolve(conn.result)
    conn.onerror = () =>
      reject(Error('This browser blocked file storage. Open the HTML directly in Chrome.'))
  })
async function dbRun(action) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('docs', 'readwrite'),
      r = action(tx.objectStore('docs'))
    tx.oncomplete = () => {
      db.close()
      resolve(r.result)
    }
    tx.onabort = () => {
      db.close()
      reject(Error('Browser storage is full or unavailable.'))
    }
  })
}
const links = new Map()
export async function listPDFs() {
  const rows = await dbRun((table) => table.getAll())
  return rows.reverse().map(({ id, paper, file }) => {
    if (!links.has(id)) links.set(id, URL.createObjectURL(file))
    return { ...paper, localURL: links.get(id) }
  })
}
export async function removePDF(id) {
  await dbRun((t) => t.delete(id))
  if (links.has(id)) {
    URL.revokeObjectURL(links.get(id))
    links.delete(id)
  }
}

function cleanPhrase(text, limit = 26) {
  const words = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[,.;:\s—-]+|[,.;:\s—-]+$/g, '')
    .split(' ')
  let out = ''
  for (const w of words) {
    if (out.length + w.length + (out ? 1 : 0) > limit) break
    out = (out + ' ' + w).trim()
  }
  return out || String(text || '').slice(0, limit)
}

function extractMetrics(notes) {
  const pat = /\b\d+(?:\.\d+)?\s*(?:[%×](?!\w)|(?:percent|dB|BLEU|FID|ROUGE|F1|AUC|ms|hours?|days?|x|M|B|K|k)\b)/gi
  const found = []
  const seen = new Set()
  for (const n of notes) {
    let m
    while ((m = pat.exec(n.text)) !== null) {
      const disp = m[0].replace(/\s+/g, ' ').trim()
      const num = parseFloat(disp)
      const key = disp.toLowerCase() + '-' + n.page
      if (!num || num <= 0 || seen.has(key)) continue
      seen.add(key)
      const before = n.text.slice(Math.max(0, m.index - 32), m.index).trim()
      found.push({
        label: cleanPhrase(before.length >= 4 ? before : n.text.slice(Math.max(0, m.index - 20), m.index + 24), 30),
        display: disp,
        numeric: num,
        page: n.page,
        tag: n.label === 'Excerpt' ? 'result' : n.label,
        detail: n.text.slice(0, 165),
        tone: n.label === 'Findings' || n.label === 'Overview' ? 'ok' : 'neutral',
      })
      if (found.length >= 5) return found
    }
  }
  return found
}

function extractTerms(text, fallback) {
  const stop = new Set(
    'the and for that with this from are was were have has had into using used use based our their paper model method results data show shows shown approach proposed propose present presents introduce introduces study work time also more than such between when where which while over can may these those achieve achieves achieved across'.split(' '),
  )
  const picks = []
  const seen = new Set()
  for (const w of text.match(/\b[A-Za-z][A-Za-z0-9-]{3,}\b/g) || []) {
    const low = w.toLowerCase()
    if (stop.has(low) || seen.has(low)) continue
    seen.add(low)
    picks.push(w)
    if (picks.length >= 4) break
  }
  while (picks.length < fallback.length) picks.push(fallback[picks.length])
  return picks
}

function buildStoryboard(title, notes, figures) {
  const byLabel = {}
  for (const n of notes) if (!byLabel[n.label]) byLabel[n.label] = n
  const overview = byLabel.Overview || notes[0]
  const approach = byLabel.Approach || notes[Math.min(1, notes.length - 1)]
  const findings = byLabel.Findings || notes[Math.min(2, notes.length - 1)]
  const data = byLabel.Data || approach
  const caveats = byLabel.Caveats
  const shortTitle = cleanPhrase(title, 48)
  const terms = extractTerms(overview.text + ' ' + approach.text, ['Input', 'Encoder', 'Method', 'Output'])
  const metrics = extractMetrics(notes)
  const slides = [
    {
      heading: `How ${shortTitle} Works`,
      caption: overview.text.slice(0, 200),
      diagram: terms.slice(0, 3),
      scene: {
        type: 'schematic',
        title: shortTitle,
        subtitle: `Core concepts extracted from p. ${overview.page} & p. ${approach.page}`,
        page: overview.page,
        nodes: [
          { label: terms[0], role: 'input / setup', page: data.page, detail: data.text.slice(0, 165) },
          { label: terms[1], role: 'core idea', page: overview.page, detail: overview.text.slice(0, 165) },
          { label: terms[2], role: 'method', page: approach.page, detail: approach.text.slice(0, 165) },
          { label: terms[3], role: 'result', page: findings.page, detail: findings.text.slice(0, 165) },
        ],
      },
    },
  ]
  figures.slice(0, 2).forEach((fig, idx) => {
    slides.push({
      heading: `Paper Figure · Page ${fig.page}`,
      caption: fig.caption.slice(0, 190),
      diagram: [`Page ${fig.page}`, 'Visual', 'Evidence'],
      scene: {
        type: 'figure',
        figureIndex: idx,
        title: `Original Page Visual · p. ${fig.page}`,
        subtitle: 'Rendered directly from your uploaded PDF for full visual context',
        page: fig.page,
        caption: fig.caption,
        detail: fig.caption,
      },
    })
  })
  slides.push({
    heading: 'End-to-End Paper Pipeline',
    caption: approach.text.slice(0, 195),
    diagram: ['Data', 'Method', 'Results'],
    scene: {
      type: 'timeline',
      title: 'Execution Flow Across the Paper',
      subtitle: 'Click any phase lane to inspect its source sentence',
      page: approach.page,
      lanes: [
        { label: 'Data / Setup', bar: cleanPhrase(data.text, 26), start: 0, span: 0.34, page: data.page, detail: data.text.slice(0, 165) },
        { label: 'Approach', bar: cleanPhrase(approach.text, 26), start: 0.28, span: 0.42, page: approach.page, detail: approach.text.slice(0, 165) },
        { label: 'Findings', bar: cleanPhrase(findings.text, 26), start: 0.62, span: 0.36, page: findings.page, detail: findings.text.slice(0, 165) },
      ],
    },
  })
  if (metrics.length >= 2) {
    slides.push({
      heading: 'Key Numbers Reported',
      caption: findings.text.slice(0, 195),
      diagram: metrics.slice(0, 3).map((m) => m.display),
      scene: {
        type: 'bars',
        title: 'Numbers Mentioned in This Paper',
        subtitle: 'Click any bar to verify its surrounding excerpt',
        page: metrics[0].page,
        bars: metrics.slice(0, 5),
      },
    })
  } else {
    slides.push({
      heading: 'Core Claims at a Glance',
      caption: findings.text.slice(0, 195),
      diagram: ['Overview', 'Approach', 'Findings'],
      scene: {
        type: 'matrix',
        title: 'Structured Claim Matrix',
        subtitle: 'Click any row to read the extracted sentence',
        columns: ['Statement', 'Role', 'Kind', 'Source'],
        page: findings.page,
        rows: [overview, approach, data, findings].map((n) => ({
          label: cleanPhrase(n.text, 42),
          value: n.label,
          tag: 'excerpt',
          page: n.page,
          tone: n.label === 'Findings' ? 'ok' : 'neutral',
          detail: n.text.slice(0, 165),
        })),
      },
    })
  }
  slides.push({
    heading: 'Trade-Offs & Key Takeaway',
    caption: (caveats ? caveats.text : findings.text).slice(0, 195),
    diagram: ['Challenge', 'Takeaway', 'Verify'],
    scene: {
      type: 'compare',
      title: 'Context & Limitations',
      subtitle: 'Always weigh reported strengths against caveats',
      page: (caveats || findings).page,
      left: {
        heading: 'Caveats / Open Questions',
        page: (caveats || overview).page,
        text: caveats ? caveats.text.slice(0, 190) : 'No explicit limitation matched automatically. Check the discussion section directly.',
      },
      right: {
        heading: 'Main Finding',
        page: findings.page,
        text: findings.text.slice(0, 190),
      },
    },
  })
  return slides
}

async function renderFigureSnapshot(doc, pageNum, caption) {
  try {
    const page = await doc.getPage(pageNum)
    const vp = page.getViewport({ scale: 1 })
    const scale = Math.min(1.1, 680 / Math.max(1, vp.width))
    const scaled = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(scaled.width)
    canvas.height = Math.round(scaled.height)
    const ctx = canvas.getContext('2d')
    await page.render({ canvasContext: ctx, viewport: scaled }).promise
    return {
      id: 'fig-' + pageNum,
      page: pageNum,
      caption: caption || `Rendered figure context from page ${pageNum}`,
      src: canvas.toDataURL('image/jpeg', 0.72),
    }
  } catch {
    return null
  }
}

export async function addPDF(data) {
  const file = data.get('file')
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/build/pdf.mjs')
  if (!GlobalWorkerOptions.workerSrc?.startsWith('blob:'))
    GlobalWorkerOptions.workerSrc = URL.createObjectURL(
      new Blob([script], { type: 'text/javascript' }),
    )
  const task = getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    disableFontFace: true,
    useWorkerFetch: false,
  })
  try {
    const doc = await task.promise
    if (doc.numPages > 80) throw Error('Choose a document of at most 80 pages.')
    const title = data.get('title').trim() || file.name.replace(/\.pdf$/i, '').slice(0, 160)
    const sentences = []
    const figurePages = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      let text = content.items
        .map((s) => s.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .slice(0, 24000)
      const figMatch = text.match(/((?:Figure|Fig\.?)\s*\d+[.:—-]\s*[^.?!]{12,200}[.?!]?)/i)
      if (figMatch && figurePages.length < 2) {
        figurePages.push({ page: i, caption: figMatch[1].trim() })
      }
      if (i === 1) text = text.replace(/^.*?\babstract\b[\s:—-]*/i, '')
      for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/)) {
        if (
          s.length >= 38 &&
          s.length <= 680 &&
          (s.match(/[a-zA-Z]/g) || []).length > s.length * 0.45
        )
          sentences.push({ page: i, text: s, ref: 'PDF excerpt', label: 'Excerpt' })
      }
    }
    if (!sentences.length) throw Error('No readable sentences found. Scanned PDFs need OCR first.')
    const notes = []
    for (const [label, pat] of [
      ['Overview', /present|propos|introduc|paper|research|study/i],
      ['Approach', /approach|method|train|model|technique|procedure/i],
      ['Findings', /achiev|results?|demonstrat|improv|found|shows?/i],
      ['Data', /dataset|sample|collected|corpus|participant/i],
      ['Caveats', /limitation|however|future work|bias|weakness/i],
    ]) {
      let index = sentences.findIndex((s) => pat.test(s.text))
      if (!notes.length && index === -1) index = 0
      if (index >= 0) notes.push({ ...sentences.splice(index, 1)[0], label })
    }
    if (!figurePages.length && doc.numPages >= 2) {
      figurePages.push({ page: 2, caption: `Visual page overview from page 2 of ${title}` })
    }
    const figures = []
    for (const fp of figurePages) {
      const snap = await renderFigureSnapshot(doc, fp.page, fp.caption)
      if (snap) figures.push(snap)
    }
    const allNotes = [...notes, ...sentences].slice(0, 280)
    const slides = buildStoryboard(title, allNotes, figures)
    const id = 'pdf-' + crypto.randomUUID()
    const paper = {
      id,
      title,
      short: title.slice(0, 50),
      by: 'Private PDF',
      venue: 'Your uploads',
      year: '',
      topics: ['Uploads'],
      notes: allNotes,
      summaryCount: notes.length,
      hook: allNotes[0].text,
      private: true,
      figures,
      seconds: slides.length * 10,
      slides,
      plans: [],
    }
    await dbRun((t) => t.put({ id, file, paper }))
    links.set(id, URL.createObjectURL(file))
    return { ...paper, localURL: links.get(id) }
  } finally {
    await task.destroy()
  }
}

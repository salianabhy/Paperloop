import papers from '../../server/data/papers.json'
export { papers }
const covers = import.meta.glob('./images/*.webp', { eager: true, import: 'default' })
export const art = (id) => covers['./images/' + id + '.webp'] || covers['./images/resnet.webp']
export const groups = ['AI & ML', 'Computer Vision', 'Generative AI', 'NLP', 'Robotics']
export const levels = ['Beginner', 'Intermediate', 'Advanced']
export const time = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
export const url = (p, page = 1) =>
  p.private
    ? (p.localURL || '/api/pdf/' + p.id) + '#page=' + page
    : 'https://arxiv.org/pdf/' + p.arxiv + '#page=' + page
export const toggle = (list, x) => (list.includes(x) ? list.filter((k) => k !== x) : [x, ...list])
export const PUBLIC_APP_URL = 'https://thepaperloop.vercel.app'
export const standalone =
  import.meta.env?.VITE_STANDALONE === '1' ||
  location.protocol === 'file:' ||
  location.protocol === 'blob:' ||
  location.protocol === 'about:' ||
  window.PAPERLOOP_PREVIEW === true

export const examples = [
  {
    id: 'ex1',
    name: 'Riya Shah',
    topic: 'AI & ML',
    paper: 'attention',
    body: 'Try changing “cup” to “box” in the first example. Which attention heads follow the noun, and which ones stick to the same position?',
    sample: true,
  },
  {
    id: 'ex2',
    name: 'Dhruv Nair',
    topic: 'Computer Vision',
    paper: 'nerf',
    body: 'I’m comparing photo sets with different camera spacing. Does anyone want to try rendering the same scene from 8 versus 24 views?',
    sample: true,
  },
  {
    id: 'ex3',
    name: 'Sana Rao',
    topic: 'NLP',
    paper: 'rag',
    body: 'For the study assistant, I’m keeping a test set of questions that the notes cannot answer. It catches some very convincing wrong answers.',
    sample: true,
  },
]
export function week() {
  const today = new Date(Date.now() + 19800000)
  const start = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate() - ((today.getUTCDay() + 6) % 7),
  )
  const index =
    ((Math.floor((start - Date.UTC(2026, 11, 28)) / 604800000) % papers.length) + papers.length) %
    papers.length
  const p = papers[index]
  return {
    p,
    title: index === 0 ? 'Visualize attention' : p.plans[0].title,
    id: new Date(start).toISOString().slice(0, 10),
    end: new Date(start + 6 * 86400000).toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }),
  }
}
let demo = {
  profile: { name: 'Guest student' },
  data: { saved: [], groups: [], projects: {}, history: [] },
  version: 0,
  files: [],
  posts: [],
  live: false,
}
try {
  if (standalone) demo = JSON.parse(localStorage.getItem('paperloop.v1')) || demo
} catch {}
async function hashLocalPassword(password, salt) {
  const input = `${salt}:${password}`
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return btoa(input)
}

function readLocalAccounts() {
  try {
    return JSON.parse(localStorage.getItem('paperloop.accounts.v1') || '{}')
  } catch {
    return {}
  }
}

function writeLocalAccounts(map) {
  try {
    localStorage.setItem('paperloop.accounts.v1', JSON.stringify(map))
  } catch {}
}

export async function request(path, method = 'GET', body) {
  if (standalone) {
    if (path === 'auth' && method === 'POST') {
      const mode = body?.mode === 'login' ? 'login' : 'register'
      const email = String(body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      const name = String(body?.name || '').trim()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error('Enter a valid email address.')
      if (password.length < 8) throw Error('Password must be at least 8 characters.')
      const accounts = readLocalAccounts()
      if (mode === 'register') {
        if (!name) throw Error('Enter your display name.')
        if (accounts[email]) throw Error('That email is registered. Try signing in.')
        const salt = Math.random().toString(36).slice(2) + Date.now().toString(36)
        const hash = await hashLocalPassword(password, salt)
        accounts[email] = { name, email, salt, hash, data: structuredClone(demo.data) }
        writeLocalAccounts(accounts)
        demo.profile = { name, email }
      } else {
        const acct = accounts[email]
        if (!acct) throw Error('Check your email and password.')
        const hash = await hashLocalPassword(password, acct.salt)
        if (hash !== acct.hash) throw Error('Check your email and password.')
        demo.profile = { name: acct.name, email: acct.email }
        demo.data = structuredClone(acct.data || { saved: [], groups: [], projects: {}, history: [] })
      }
      try {
        localStorage.setItem('paperloop.v1', JSON.stringify(demo))
      } catch {}
      return { ok: true, profile: demo.profile }
    }
    if (path === 'auth/reset' && method === 'POST') {
      const email = String(body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error('Enter a valid email address.')
      if (password.length < 8) throw Error('New password must be at least 8 characters.')
      const accounts = readLocalAccounts()
      const acct = accounts[email]
      if (!acct) throw Error('No local account found for that email.')
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36)
      acct.salt = salt
      acct.hash = await hashLocalPassword(password, salt)
      writeLocalAccounts(accounts)
      return { ok: true }
    }
    if (path === 'logout' && method === 'POST') {
      if (demo.profile?.email) {
        const accounts = readLocalAccounts()
        if (accounts[demo.profile.email]) {
          accounts[demo.profile.email].data = structuredClone(demo.data)
          writeLocalAccounts(accounts)
        }
      }
      demo = {
        ...demo,
        profile: { name: 'Guest student' },
        data: { saved: [], groups: [], projects: {}, history: [] },
      }
      try {
        localStorage.setItem('paperloop.v1', JSON.stringify(demo))
      } catch {}
      return { ok: true }
    }
    if (path === 'account' && method === 'DELETE') {
      if (demo.profile?.email) {
        const accounts = readLocalAccounts()
        delete accounts[demo.profile.email]
        writeLocalAccounts(accounts)
      }
      demo = {
        ...demo,
        profile: { name: 'Guest student' },
        data: { saved: [], groups: [], projects: {}, history: [] },
      }
      try {
        localStorage.setItem('paperloop.v1', JSON.stringify(demo))
      } catch {}
      return { ok: true }
    }
    if (path === 'upload') return (await import('./offline')).addPDF(body)
    if (path.startsWith('pdf/')) {
      const id = path.slice(4)
      await (await import('./offline')).removePDF(id)
      for (const k of ['saved', 'history']) demo.data[k] = demo.data[k].filter((x) => x !== id)
      for (const [key, proj] of Object.entries(demo.data.projects))
        if (proj.paper === id) delete demo.data.projects[key]
    }
    if (path === 'state' && body) {
      const { version, ...data } = body
      demo = { ...demo, data, version: version + 1 }
      if (demo.profile?.email) {
        const accounts = readLocalAccounts()
        if (accounts[demo.profile.email]) {
          accounts[demo.profile.email].data = structuredClone(data)
          writeLocalAccounts(accounts)
        }
      }
    }
    if (path === 'posts' && body)
      demo.posts.unshift({
        ...body,
        id: Date.now(),
        name: demo.profile.name,
        mine: true,
        created: Date.now() / 1000,
      })
    if (path.startsWith('posts/'))
      demo.posts = demo.posts.filter((p) => String(p.id) !== path.split('/')[1])
    if (path === 'profile') demo.profile = body
    try {
      localStorage.setItem('paperloop.v1', JSON.stringify(demo))
    } catch {}
    if (path === 'state' && method === 'GET') {
      let files = []
      try {
        files = await (await import('./offline')).listPDFs()
      } catch {}
      return structuredClone({ ...demo, files })
    }
    return structuredClone(path.startsWith('posts') ? demo.posts : demo)
  }
  const form = body instanceof FormData
  const res = await fetch('/api/' + path, {
    method,
    headers: form ? {} : { 'Content-Type': 'application/json' },
    body: form ? body : body ? JSON.stringify(body) : undefined,
  })
  let result = await res.json().catch(() => ({}))
  if (!res.ok)
    throw Error(
      typeof result.detail === 'string'
        ? result.detail
        : result.detail?.[0]?.msg || 'The request failed. Please try again.',
    )
  return result
}

// Compact passage retrieval for key-free reading. Score the actual excerpts and
// curated section notes. Intent hints help when question words and labels differ.
const stop = new Set(
  'how why did was the and for has his can all are any get out our its but could should would what which where who with without while were have they from tell give there that these about main them used does into this paper study show please explain their researchers authors need like will more only when very then much many been methodologically find tell yours help things research'.split(
    ' ',
  ),
)
function words(text) {
  return (
    text
      .toLowerCase()
      .match(/[a-z0-9]{3,}/g)
      ?.filter((w) => !stop.has(w))
      .map((w) => w.replace(/(ing|ies|ed|s)$/, '')) || []
  )
}
export function retrieve(p, q, depth = 0) {
  const low = q.toLowerCase()
  if (
    !p.private &&
    /who (wrote|published|authored)|authors?|publication|what year/.test(low) &&
    !/(result|data|method|use|train|how|why|find)/.test(low)
  )
    return {
      answer:
        p.title +
        ' · ' +
        p.by +
        ' · ' +
        p.venue +
        ' ' +
        p.year +
        '. The title page lists the complete author team.',
      refs: [0],
    }
  const hints = [
    [
      /limitation|weakness|drawback|trade.off|caveat|disadvantage|downside|expensive|problem with|shortcoming/,
      5,
      'caveats',
    ],
    [/hardware|gpu|tpu|compute|computational|how long|cost|how much time/, 6, 'approach'],
    [/data|corpus|corpora|sample size|train.* on|benchmark.*use/, 3, 'data'],
    [
      /achieve|perform|score|finding|results?|outcome|conclusion|accuracy|find out|did .*find|metric/,
      4,
      'findings',
    ],
    [
      /equation|math|formula|scal(ed|ing)|query|queries|keys|dot.product|heads|technical/,
      2,
      'approach',
    ],
    [
      /how .*work|architect|method|approach|technique|implement|design|mechanism|procedure/,
      1,
      'approach',
    ],
    [
      /summary|summari[sz]e|simple|key idea|about|contribution|overview|beginner|core idea|eli5|problem .*solve|purpose|novelty/,
      0,
      'overview',
    ],
  ]
  const intent = hints.find(([re]) => re.test(low))
  const query = [...new Set(words(q))]
  const bags = p.notes.map((n) => words(n.text + ' ' + n.label + ' ' + n.ref))
  const counts = new Map(query.map((w) => [w, bags.filter((b) => b.includes(w)).length]))
  const ranked = bags
    .map((bag, i) => {
      let score = 0
      for (const w of query) {
        const tf = bag.filter((v) => v === w).length
        if (tf) {
          const df = counts.get(w)
          score +=
            (Math.log(1 + (bags.length - df + 0.5) / (df + 0.5)) * tf * 2.2) /
            (tf + 1.2 * (0.25 + (0.75 * bag.length) / 28))
        }
      }
      if (
        score > 0 &&
        /how many|how much|number of|what percentage|what fraction/.test(low) &&
        /\d/.test(p.notes[i].text)
      )
        score += 1.75
      if (intent && (p.private ? p.notes[i].label.toLowerCase() === intent[2] : i === intent[1]))
        score += p.private ? 4 : 12
      return { i, score }
    })
    .sort((a, b) => b.score - a.score)
  let refs = ranked
    .filter((r) => r.score > 0.18)
    .slice(0, 1)
    .map((x) => x.i)
  if (
    !p.private &&
    !intent &&
    /^(what (is|are)|explain) (the )?(transformers?|self.attention|attention|bert|resnet|rag|vit|nerf|diffusion|rt-1|ddpm)\??$/i.test(
      low,
    )
  )
    refs = [0]
  if (!refs.length)
    return {
      answer:
        'I couldn’t find evidence for that in the indexed material. Try a term from the paper, or open the original to check.',
      refs: [],
    }
  if (!p.private && refs[0] === 0 && depth > 0) refs.push(depth === 2 ? 2 : 1)
  if (!p.private && refs[0] === 1 && depth === 2) refs.push(2)
  return { answer: refs.map((i) => p.notes[i].text).join('\n\n'), refs }
}

export function planFor(p, i) {
  if (!p.private) return p.plans[i]
  const name = p.title.slice(0, 58)
  return {
    title: ['Evidence map', 'Replication notebook', 'Robustness study'][i] + ' · ' + name,
    description: [
      'Create a source-linked map of claims in this paper.',
      'Try to reproduce one reported result and measure the gap.',
      'Stress-test one assumption against a controlled baseline.',
    ][i],
    dataset: [
      'Extracted PDF sentences',
      'Original dataset if licensed, or a documented public substitute',
      'Two held-out data slices relevant to the paper',
    ][i],
    stack: [
      ['Python', 'pandas', 'Streamlit'],
      ['Jupyter', 'NumPy', 'Matplotlib'],
      ['Python', 'SciPy', 'MLflow'],
    ][i],
    steps: [
      'Start from page ' + p.notes[0].page + '. Identify a testable claim in “' + name + '”.',
      [
        'Link three claims to their methods, data and page references.',
        'Specify the reported metric, split and preprocessing and implement a small baseline.',
        'Choose one variable to perturb and register the metric before testing.',
      ][i],
      [
        'Check each link against the PDF and flag unsupported statements.',
        'Compare a repeatable run to the published value. Document any substitutions.',
        'Run five seeds per condition and report paired differences and confidence intervals.',
      ][i],
      'Package your notebook, citations and limitations. Keep private source material out of the public demo.',
    ],
  }
}

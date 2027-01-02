import React, { useEffect, useState, useRef, useContext, createContext } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Compass,
  Sparkles,
  Blocks,
  UsersRound,
  Bookmark,
  FolderKanban,
  FileUp,
  History,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Upload,
  Plus,
  Search,
  ArrowUpRight,
  Share2,
  ArrowRight,
  ArrowLeft,
  Menu,
  X,
  Check,
  FileText,
  GraduationCap,
  RefreshCw,
  Scale,
  Trash2,
  Trophy,
  MessageCircle,
  ExternalLink,
  Copy,
  Github,
  Send,
  ArrowUp,
  FlaskConical,
  Download,
  LibraryBig,
  GalleryVertical,
  PlayCircle,
  Sun,
  Moon,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
} from 'lucide-react'
import {
  papers,
  groups,
  levels,
  week,
  art,
  toggle,
  examples,
  url,
  time,
  request,
  standalone,
  retrieve,
  planFor,
  PUBLIC_APP_URL,
} from './data'
import Playground, { projectFile, download } from './Playground'
import { CuratedScene } from './diagrams/CuratedScenes'
import ScrollFeed from './ScrollFeed'
import Landing from './Landing'
import PaperWorkspace from './lecture/PaperWorkspace'
import Paper2CodeWorkspace from './code/Paper2CodeWorkspace'
import { exportReelWebm } from './recorder'
import Player from './Player'
import { getInitialTheme, applyTheme } from './theme'
import './style.css'
import './theme-dark.css'

const Context = createContext(null)
const useApp = () => useContext(Context)
const navigation = [
  ['Discover', Compass],
  ['Scroll', GalleryVertical],
  ['Deep Lecture', PlayCircle],
  ['Research AI', Sparkles],
  ['Paper2Build', Blocks],
  ['Community', UsersRound],
  ['Saved papers', Bookmark],
  ['My projects', FolderKanban],
  ['History', History],
  ['My uploads', FileUp],
]
const challenge = week()
const hash = () => new URLSearchParams(location.hash.slice(1))
const link = (p, path = 'Discover') => '#' + new URLSearchParams({ paper: p.id, tab: path })
const initials = (s) =>
  s
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

function Mark() {
  return (
    <svg
      viewBox="0 0 40 40"
      width="36"
      height="36"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
    >
      <path d="M6 23 21 8a7 7 0 0 1 10 10L16 33a4.5 4.5 0 0 1-6-6L25 12" />
      <path d="m14 26 15-15a4 4 0 0 1 6 6L20 32M26 14 11 29a4 4 0 1 1-6-6L20 8" />
    </svg>
  )
}
const Logo = () => (
  <span className="brand">
    <Mark />
    Paperloop
  </span>
)
function IconBtn({ title, children, ...props }) {
  return (
    <button className="iconBtn" title={title} aria-label={title} {...props}>
      {children}
    </button>
  )
}
function Save({ paper }) {
  const { data, update, notify } = useApp(),
    saved = data.saved.includes(paper.id)
  return (
    <IconBtn
      title={saved ? 'Remove bookmark' : 'Save paper'}
      aria-pressed={saved}
      onClick={async () => {
        if (await update({ saved: toggle(data.saved, paper.id) }))
          notify(saved ? 'Bookmark removed' : 'Saved to your library')
      }}
    >
      <Bookmark fill={saved ? 'currentColor' : 'none'} />
    </IconBtn>
  )
}
function Source({ p, i }) {
  let note = p.notes[i]
  return (
    <a className="cite" href={url(p, note.page)} target="_blank" rel="noreferrer" title={note.text}>
      {note.ref} · p. {note.page} <ArrowUpRight size={13} />
    </a>
  )
}
function PaperLink({ p, label = 'Read paper' }) {
  return (
    <a href={url(p)} className="action paperlink" target="_blank" rel="noreferrer">
      <FileText />
      {label}
      <ArrowUpRight size={15} />
    </a>
  )
}
function Thumb({ p, mini = false }) {
  return (
    <div className={'thumb ' + (mini ? 'mini' : '')}>
      <img alt="" src={art(p.id)} />
      {!mini && <small>{p.private ? 'PDF' : time(p.seconds)}</small>}
    </div>
  )
}
function PaperRow({ paper, onClick, children }) {
  return (
    <div className="paperRow row">
      <button className="item row" onClick={onClick}>
        <Thumb p={paper} />
        <div>
          <b>{paper.title}</b>
          <small>
            {paper.by}
            {paper.year ? ' · ' + paper.year : ''}
          </small>
        </div>
      </button>
      {children}
    </div>
  )
}
function Modal({ title, children, close }) {
  const ref = useRef(null)
  useEffect(() => {
    let d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="row between">
          <h2>{title}</h2>
          <IconBtn title="Close" onClick={close}>
            <X />
          </IconBtn>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function App() {
  const [state, set] = useState(null),
    [error, err] = useState(''),
    [message, msg] = useState(''),
    [modal, show] = useState(''),
    [menu, open] = useState(false)
  const pathPaper = location.pathname.match(/^\/p\/([^/?#]+)/)?.[1]
  const [page, setPage] = useState(
      hash().get('tab') || (pathPaper ? 'Discover' : location.hash ? 'Discover' : 'Landing'),
    ),
    [pid, setPid] = useState(hash().get('paper') || pathPaper || 'attention'),
    [topic, choose] = useState('For you')
  const [level, changeLevel] = useState(
      [1, 2].includes(+hash().get('level')) ? +hash().get('level') : 0,
    ),
    [start, shouldStart] = useState(false),
    [query, search] = useState(''),
    [currentPost, compose] = useState(null),
    [prefillArxiv, setPrefillArxiv] = useState('')
  const [mastered, setMastered] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('paperloop.mastered') || '[]')
    } catch {
      return []
    }
  })
  const [theme, setTheme] = useState(() => getInitialTheme())
  const toggleTheme = () => setTheme((prev) => applyTheme(prev === 'dark' ? 'light' : 'dark'))
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  const markMastered = (id) => {
    setMastered((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      try {
        localStorage.setItem('paperloop.mastered', JSON.stringify(next))
      } catch {}
      return next
    })
  }
  const timeout = useRef(),
    sync = useRef(false),
    [busy, working] = useState(false),
    [codeContext, setCodeContext] = useState(null),
    [askPrompt, setAskPrompt] = useState('')
  const notify = (s) => {
    msg(s)
    clearTimeout(timeout.current)
    timeout.current = setTimeout(() => msg(''), 3300)
  }
  async function load() {
    try {
      let result = await request('state')
      set(result)
      err('')
    } catch {
      err('Could not reach the server. Start Paperloop and try again.')
    }
  }
  useEffect(() => {
    load()
    const params = new URLSearchParams(location.search)
    const extArxiv = params.get('arxiv')
    if (extArxiv) {
      setPage('Discover')
      setPrefillArxiv(extArxiv)
      show('upload')
      try {
        history.replaceState({}, '', location.pathname + '#tab=Discover')
      } catch {}
    }
    const onhash = () => {
      setPage(hash().get('tab') || 'Discover')
      setPid(hash().get('paper') || 'attention')
      changeLevel([1, 2].includes(+hash().get('level')) ? +hash().get('level') : 0)
      choose('For you')
      shouldStart(false)
      show('')
      open(false)
      clearScroll()
    }
    const cmd = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show('search')
      }
      if (e.key === 'Escape') open(false)
    }
    window.addEventListener('hashchange', onhash)
    window.addEventListener('keydown', cmd)
    return () => {
      window.removeEventListener('hashchange', onhash)
      window.removeEventListener('keydown', cmd)
    }
  }, [])
  function clearScroll() {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  async function update(patch) {
    if (sync.current) {
      notify('Still saving. Try again in a moment.')
      return false
    }
    sync.current = true
    working(true)
    try {
      let data = { ...state.data, ...patch }
      const { version } = await request('state', 'PUT', { ...data, version: state.version })
      set((s) => ({ ...s, version, data }))
      return true
    } catch (e) {
      notify(e.message)
      return false
    } finally {
      sync.current = false
      working(false)
    }
  }
  const all = [...papers, ...(state?.files || [])],
    p = all.find((p) => p.id === pid) || papers[0]
  function setLevel(i) {
    changeLevel(i)
    try {
      history.replaceState({}, '', link(p, 'Paper2Build') + '&level=' + i)
    } catch {}
  }
  function go(dest, paper, opts = {}) {
    if (!paper) paper = p.private && dest === 'Discover' && !p.slides?.length ? papers[0] : p
    if (!opts.keep) choose('For you')
    if (paper.private && dest === 'Discover' && !paper.slides?.length) dest = 'Research AI'
    if (paper.private && dest === 'Community') paper = papers[0]
    if (dest === 'Paper2Build') {
      changeLevel(opts.level ?? 0)
      setCodeContext(opts.codeContext || null)
    }
    if (dest === 'Research AI' && opts.askPrompt) {
      setAskPrompt(opts.askPrompt)
    }
    setPid(paper.id)
    setPage(dest)
    shouldStart(!!opts.play)
    open(false)
    show('')
    search('')
    clearScroll()
    const href = link(paper, dest) + (opts.level ? '&level=' + opts.level : '')
    if (location.hash !== href)
      try {
        history.pushState({}, '', href)
      } catch {}
  }
  useEffect(() => {
    if (!state || !['Discover', 'Research AI', 'Paper2Build'].includes(page)) return
    document.title = page + ' · Paperloop'
    if (state.data.history[0] !== p.id)
      update({ history: [p.id, ...state.data.history.filter((x) => x !== p.id)].slice(0, 50) })
  }, [page, p.id, Boolean(state)])
  function shareProject(proj, weekly = false) {
    const paper = all.find((x) => x.id === proj.paper)
    compose({
      paper: paper.id,
      topic: paper.topics[0],
      body: '',
      project: proj.plan.title,
      challenge: weekly ? challenge.id : '',
      link: '',
    })
    show('post')
  }
  if (!state)
    return (
      <div className="loading">
        <Logo />
        {error ? (
          <>
            <p>{error}</p>
            <button className="action" onClick={load}>
              Retry
            </button>
          </>
        ) : (
          <span>Opening your library…</span>
        )}
      </div>
    )
  const { data, profile } = state
  const context = {
    state,
    data,
    all,
    p,
    go,
    notify,
    load,
    update,
    show,
    modal,
    page,
    topic,
    choose,
    start,
    level,
    setLevel,
    busy,
    set,
    compose,
    shareProject,
    mastered,
    markMastered,
    prefillArxiv,
    setPrefillArxiv,
    codeContext,
    setCodeContext,
    askPrompt,
    setAskPrompt,
    posts: [...state.posts, ...examples],
  }
  if (page === 'Landing') {
    return (
      <Context.Provider value={context}>
        <Landing
          papers={papers}
          theme={theme}
          profile={profile}
          onToggleTheme={toggleTheme}
          onOpenAuth={(authMode) => show(authMode === 'login' ? 'signin' : 'signup')}
          onOpenApp={(dest) => go(typeof dest === 'string' ? dest : 'Discover', papers[0])}
          onSelectPaper={(paper) => go('Discover', paper)}
          onImportArxiv={async (aid) => {
            const paper = await request('import/arxiv', 'POST', { input: aid })
            set((s) => ({ ...s, files: [paper, ...s.files] }))
            go(paper.slides?.length ? 'Discover' : 'Research AI', paper)
            notify('arXiv paper ready · Interactive explainer built')
          }}
          onUploadPdf={async (file) => {
            const fd = new FormData()
            fd.append('file', file)
            const paper = await request('upload', 'POST', fd)
            set((s) => ({ ...s, files: [paper, ...s.files] }))
            go(paper.slides?.length ? 'Discover' : 'Research AI', paper)
            notify('PDF analyzed · Interactive explainer ready')
          }}
        />
        {(modal === 'account' || modal === 'signin' || modal === 'signup') && (
          <Account initialMode={modal === 'signin' ? 'login' : 'register'} />
        )}
      </Context.Provider>
    )
  }
  const isHome = page === 'Discover'
  return (
    <Context.Provider value={context}>
      <div className={'layout ' + (menu ? 'openMenu' : '')}>
        {menu && <button className="scrim" aria-label="Close menu" onClick={() => open(false)} />}
        <aside className="side">
          <button className="logo" onClick={() => setPage('Landing')} title="Back to Landing page">
            <Logo />
          </button>
          <nav>
            {navigation.map(([name, Icon], i) => (
              <React.Fragment key={name}>
                {i === 6 && <div className="eyebrow navLabel">Library</div>}
                <button className={page === name ? 'active' : ''} onClick={() => go(name)}>
                  <Icon />
                  {name}
                  {i === 6 && !!data.saved.length && <small>{data.saved.length}</small>}
                  {i === 7 && !!Object.keys(data.projects).length && (
                    <small>{Object.keys(data.projects).length}</small>
                  )}
                </button>
              </React.Fragment>
            ))}
          </nav>
          <div className="grow" />
          <button className="campus" onClick={() => go('Community')}>
            <GraduationCap />
            {state.workspace || 'MIT Bengaluru'}
            <ChevronRight size={15} />
          </button>
          <button
            className="campus"
            style={{ marginTop: 0, marginBottom: 4, fontSize: 12, color: '#525252' }}
            onClick={() => show('legal')}
          >
            <Trophy size={14} style={{ color: '#ff6719' }} />
            {mastered.length} / {papers.length} mastered · Privacy
          </button>
          <button className="profile row" onClick={() => show('account')}>
            <span className="avatar">{initials(profile.name)}</span>
            <div>
              <b>{profile.name}</b>
              <small>
                {profile.email ? 'Manage account' : 'Sign in or register'}
              </small>
            </div>
            <ChevronsUpDown size={16} />
          </button>
        </aside>
        <main>
          <header className="row">
            <IconBtn title="Open menu" onClick={() => open(true)}>
              <Menu />
            </IconBtn>
            <h1>{page}</h1>
            <span className="grow" />
            <button className="search" aria-label="Search papers" onClick={() => show('search')}>
              <Search />
              <span>Search papers, topics...</span>
              <kbd>⌘ K</kbd>
            </button>
            <IconBtn
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun /> : <Moon />}
            </IconBtn>
            {!profile.email && (
              <>
                <button className="action" onClick={() => show('signin')}>
                  <LogIn size={15} />
                  <span>Sign in</span>
                </button>
                <button className="action primary" onClick={() => show('signup')}>
                  <UserPlus size={15} />
                  <span>Sign up</span>
                </button>
              </>
            )}
            <button
              aria-label="Upload paper"
              className="action upload"
              onClick={() => show('upload')}
            >
              <Upload />
              <span>Upload paper</span>
            </button>
          </header>
          {isHome ? (
            <Discover />
          ) : page === 'Scroll' ? (
            <ScrollFeed
              list={all.filter((x) => x.slides?.length > 0)}
              saved={data.saved}
              onSave={async (paper) => {
                const already = data.saved.includes(paper.id)
                if (await update({ saved: toggle(data.saved, paper.id) }))
                  notify(already ? 'Bookmark removed' : 'Saved to your library')
              }}
              onAsk={(paper) => go('Research AI', paper)}
              onBuild={(paper) => go('Paper2Build', paper)}
              onOpen={(paper) => go('Discover', paper)}
              onNotify={notify}
              onImportArxiv={(aid) => {
                setPrefillArxiv(aid)
                show('upload')
              }}
            />
          ) : page === 'Deep Lecture' ? (
            <PaperWorkspace
              key={p.id}
              paper={p}
              notify={notify}
              onAskAI={(paper, promptText) =>
                go('Research AI', paper, promptText ? { askPrompt: promptText } : {})
              }
              onBuild={(paper, ctx) =>
                go('Paper2Build', paper, ctx ? { codeContext: ctx } : {})
              }
            />
          ) : page === 'Research AI' ? (
            <Study key={p.id} />
          ) : page === 'Paper2Build' ? (
            <Build key={p.id} />
          ) : page === 'Community' ? (
            <Community />
          ) : (
            <Library page={page} />
          )}
        </main>
        <div className="mobilebar">
          {navigation.slice(0, 4).map(([name, Icon]) => (
            <button className={page === name ? 'on' : ''} key={name} onClick={() => go(name)}>
              <Icon />
              {name}
            </button>
          ))}
        </div>
      </div>
      {modal === 'search' && (
        <Modal
          title="Find research"
          close={() => {
            show('')
            search('')
          }}
        >
          <input
            autoFocus
            className="field"
            placeholder="Search by title, topic, author or arXiv ID"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="results">
            {(() => {
              const found = all.filter((p) =>
                [p.title, p.short, p.by, p.topics.join(' '), p.arxiv, p.hook]
                  .join(' ')
                  .toLowerCase()
                  .includes(query.toLowerCase().trim()),
              )
              return found.length ? (
                found.map((a) => (
                  <PaperRow key={a.id} paper={a} onClick={() => go('Discover', a)}>
                    <Save paper={a} />
                  </PaperRow>
                ))
              ) : (
                <p>No matches in your library.</p>
              )
            })()}
          </div>
        </Modal>
      )}
      {modal === 'post' && <PostEditor draft={currentPost} />}
      {modal === 'share' && <Share />}
      {(modal === 'account' || modal === 'signin' || modal === 'signup') && (
        <Account initialMode={modal === 'signin' ? 'login' : 'register'} />
      )}
      {modal === 'upload' && <UploadPaper initialArxiv={prefillArxiv} />}
      {modal === 'legal' && <LegalModal close={() => show('')} />}
      {modal === 'battle' && <Compare />}
      {modal === 'lab' && (
        <Modal
          title={
            {
              nerf: 'NeRF ray-marching sandbox',
              diffusion: 'DDPM live denoising sandbox',
              vit: 'ViT patch attention explorer',
            }[p.id] || 'Attention visualizer'
          }
          close={() => show('')}
        >
          {['nerf', 'diffusion', 'vit'].includes(p.id) ? (
            <div style={{ aspectRatio: '16/10', position: 'relative' }}>
              <CuratedScene
                paperId={p.id}
                slideIndex={p.id === 'nerf' ? 2 : p.id === 'diffusion' ? 0 : 2}
                progress={0.45}
              />
            </div>
          ) : (
            <Playground />
          )}
        </Modal>
      )}
      {modal === 'challenge' && <Challenge />}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </Context.Provider>
  )
}

function Discover() {
  const { p, posts, go, topic, choose, show, modal, start, data, state, set, notify, markMastered } = useApp()
  const [upgrading, setUpgrading] = useState(false)
  async function upgradeExplainer() {
    if (!state.profile.email) {
      show('account')
      return
    }
    setUpgrading(true)
    try {
      const updated = await request(`uploads/${p.id}/explainer`, 'POST')
      set((s) => ({ ...s, files: s.files.map((f) => (f.id === updated.id ? updated : f)) }))
      notify('Interactive diagrams upgraded and saved')
    } catch (e) {
      notify(e.message)
    } finally {
      setUpgrading(false)
    }
  }
  const [autoplay, auto] = useState(true),
    [tab, select] = useState(0),
    player = useRef(),
    [expanded, more] = useState(false)
  const [ordered] = useState(() => {
    const interests = [
      ...data.groups,
      ...papers.filter((x) => data.saved.includes(x.id)).map((x) => x.topics[0]),
    ]
    const score = (x) =>
      interests.filter((t) => x.topics.includes(t)).length - (data.saved.includes(x.id) ? 0.25 : 0)
    return [...papers].sort((a, b) => score(b) - score(a))
  })
  const list =
    topic === 'For you'
      ? ordered
      : papers.filter((a) => a.topics.includes(topic))
  const activeList = p.private ? [p, ...list] : list
  const idx = activeList.findIndex((a) => a.id === p.id),
    queue = [...activeList.slice(idx + 1), ...activeList.slice(0, idx)]
  function skip(play = false, delta = 1) {
    if (activeList.length > 1)
      go('Discover', activeList[(idx + delta + activeList.length) % activeList.length], { keep: true, play })
  }
  function filter(t) {
    const matches = t === 'For you' ? ordered : papers.filter((a) => a.topics.includes(t))
    choose(t)
    go('Discover', matches[0], { keep: true })
    more(false)
  }
  useEffect(() => {
    select(0)
  }, [p.id])
  useEffect(() => {
    const keys = (e) => {
      if (modal || e.target.closest('input,textarea,button,select,a,[contenteditable]')) return
      if (e.key === 'ArrowRight') skip()
      if (e.key === 'ArrowLeft') skip(false, -1)
      if (e.key === ' ') {
        e.preventDefault()
        player.current?.toggle()
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  if (p.private && !p.slides?.length) return <Study />
  const related = posts.filter((a) => a.paper === p.id)
  return (
    <>
      <div className="topicRow row">
        <div className="chips">
          {['For you', ...groups].map((t, i) => (
            <button key={t} className={topic === t ? 'selected' : ''} onClick={() => filter(t)}>
              {!i && <Sparkles size={15} />}
              {t}
            </button>
          ))}
        </div>
        <span className="grow" />
        <button aria-label="Compare" className="compareTop" onClick={() => show('battle')}>
          <Scale />
          Compare
        </button>
      </div>
      <div className="discover">
        <section>
          <Player
            key={p.id}
            ref={player}
            p={p}
            back={() => skip(false, -1)}
            next={(v) => skip(v)}
            auto={autoplay}
            start={start}
            count={activeList.length}
            blocked={!!modal}
            notify={notify}
            onMaster={markMastered}
          />
          <div className="titleLine row">
            <h2>{p.title}</h2>
            <span className="grow" />
            <Save paper={p} />
            <IconBtn title="Share paper" onClick={() => show('share')}>
              <Share2 />
            </IconBtn>
          </div>
          <div className="metadata row">
            <span>{p.by}</span>
            <i />
            {p.venue} {p.year}
            {!p.private && (
              <>
                <i />
                <a href={'https://arxiv.org/abs/' + p.arxiv} target="_blank" rel="noreferrer">
                  arXiv <ArrowUpRight size={14} />
                </a>
              </>
            )}
          </div>
          <p className="hook">{p.hook}</p>
          <div className="actions row">
            <button className="action primary" onClick={() => go('Deep Lecture')}>
              <PlayCircle />
              10-min deep lecture
            </button>
            <button className="action" onClick={() => go('Paper2Build')}>
              <Blocks />
              Build a project
            </button>
            <button className="action ai" onClick={() => go('Research AI')}>
              <Sparkles />
              Ask Research AI
            </button>
            {p.private && state.live && !standalone && (
              <button className="action" disabled={upgrading} onClick={upgradeExplainer}>
                <Sparkles />
                {upgrading ? 'Upgrading…' : 'Upgrade diagrams with AI'}
              </button>
            )}
            <PaperLink p={p} />
          </div>
          <div className="details">
            <div className="tabs">
              {['Key insights', 'Transcript', 'Discussion'].map((t, i) => (
                <button key={i} className={i === tab ? 'on' : ''} onClick={() => select(i)}>
                  {t}
                  {i === 2 && !!related.length && <small>{related.length}</small>}
                </button>
              ))}
            </div>
            {tab === 0 && (
              <div>
                {(p.private
                  ? Array.from({ length: Math.min(4, p.summaryCount || p.notes.length) }, (_, k) => k)
                  : [0, 4, 5]
                ).map((i) =>
                  p.notes[i] ? (
                    <div key={i} className="insight">
                      <b>{p.notes[i].label}</b>
                      <p>{p.notes[i].text}</p>
                      <Source p={p} i={i} />
                    </div>
                  ) : null,
                )}
              </div>
            )}
            {tab === 1 &&
              p.slides.map((s, i) => (
                <button className="line" key={i} onClick={() => player.current.seek(i * 10)}>
                  <small>{time(i * 10)}</small>
                  <span>{s.caption}</span>
                </button>
              ))}
            {tab === 2 && <Discussion list={related} paper={p} />}
          </div>
        </section>
        <section className="rail">
          <div className="row queueTitle">
            <h3>Up next</h3>
            <span className="grow" />
            <button
              className="switcher"
              role="switch"
              aria-checked={autoplay}
              onClick={() => auto(!autoplay)}
            >
              Autoplay <span />
            </button>
          </div>
          <div className="queue">
            {queue.slice(0, expanded ? 9 : 4).map((a) => (
              <PaperRow paper={a} onClick={() => go('Discover', a, { keep: true })} key={a.id} />
            ))}
            {!queue.length && (
              <p>
                That’s the last reel in this topic.{' '}
                <button className="text" onClick={() => filter('For you')}>
                  Explore all
                </button>
              </p>
            )}
          </div>
          {queue.length > 4 && (
            <button className="more" onClick={() => more(!expanded)}>
              {expanded ? 'Show fewer' : 'Show all ' + queue.length}
              <ChevronDown size={15} style={{ transform: expanded ? 'rotate(180deg)' : '' }} />
            </button>
          )}
          <ChallengeTile />
        </section>
      </div>
    </>
  )
}
function ChallengeTile() {
  const { show } = useApp()
  return (
    <button
      className="challenge"
      style={{
        backgroundImage:
          'linear-gradient(100deg,#1c2415 2%,#192112c9 45%,#13181012),url(' + art('challenge') + ')',
      }}
      onClick={() => show('challenge')}
    >
      <span className="eyebrow">
        <Trophy size={16} />
        Weekly challenge
      </span>
      <strong>{challenge.title}</strong>
      <span>Ends {challenge.end} · MIT Bengaluru</span>
      <b>
        View challenge <ArrowRight size={15} />
      </b>
    </button>
  )
}
function Challenge() {
  const { show, data, go, posts, shareProject } = useApp()
  const proj = data.projects[challenge.p.id + '-0']
  return (
    <Modal title="Weekly challenge" close={() => show('')}>
      <ChallengeTile />
      <h3>{challenge.p.title}</h3>
      <p>
        {challenge.p.plans[0].description} Post a link to your demo or share a result with one
        limitation. The campus challenge changes on Mondays, India time.
      </p>
      <button className="action primary" onClick={() => go('Paper2Build', challenge.p)}>
        <Blocks />
        {proj ? 'Continue project' : 'View roadmap'}
      </button>
      {proj && (
        <button className="action" onClick={() => shareProject(proj, true)}>
          Submit progress
        </button>
      )}
      <h3>Submissions</h3>
      <PostList list={posts.filter((a) => a.challenge === challenge.id)} />
    </Modal>
  )
}
function Share() {
  const { show, p, notify } = useApp(),
    [copied, set] = useState(false),
    [recording, setRecording] = useState(null)
  const target = p.private
    ? `${PUBLIC_APP_URL}/${link(p)}`
    : `${PUBLIC_APP_URL}/p/${p.id}`
  function exportDeck() {
    const md = [
      `# ${p.title}`,
      `${p.by}${p.year ? ' · ' + p.venue + ' ' + p.year : ''}`,
      '',
      p.hook,
      '',
      ...p.slides.map(
        (s, i) => `## ${i + 1}. ${s.heading}\n${s.caption}\n- Key flow: ${(s.diagram || []).join(' → ')}\n`,
      ),
      p.arxiv ? `Source: https://arxiv.org/abs/${p.arxiv}` : 'Source: Uploaded PDF',
    ].join('\n')
    download((p.short || 'paper').replace(/[^a-z0-9]+/gi, '-') + '-explainer.md', md)
  }
  async function recordVideo() {
    setRecording(0)
    try {
      await exportReelWebm(p, (pct) => setRecording(Math.round(pct * 100)))
      notify('Reel exported as .webm!')
    } catch (e) {
      notify(e.message)
    } finally {
      setRecording(null)
    }
  }
  return (
    <Modal title="Share paper" close={() => show('')}>
      {!p.private && (
        <img
          src={standalone ? `/og/${p.id}.png` : `/api/og/${p.id}.png`}
          alt={`${p.short} social preview card`}
          style={{ width: '100%', borderRadius: 12, border: '1px solid #e5e5e5', marginBottom: 10 }}
        />
      )}
      <p>{p.title}</p>
      <input className="field" readOnly value={target} onFocus={(e) => e.target.select()} />
      <p>
        {p.private
          ? 'Private link accessible only in your session.'
          : standalone
            ? 'Opens this interactive explainer directly on Paperloop.'
            : 'Opens this interactive explainer on Paperloop with a rich social preview card.'}
      </p>
      <div className="row wrap">
        <button
          className="action primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(target)
              set(true)
            } catch {
              document.querySelector('dialog input').select()
              set(document.execCommand('copy'))
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
        {p.slides?.length > 0 && (
          <button className="action" disabled={recording !== null} onClick={recordVideo}>
            <Download />
            {recording !== null ? `Recording ${recording}%…` : 'Export video (.webm)'}
          </button>
        )}
        {p.slides?.length > 0 && (
          <button className="action" onClick={exportDeck}>
            <FileText />
            Slide deck (.md)
          </button>
        )}
      </div>
    </Modal>
  )
}

function LegalModal({ close }) {
  return (
    <Modal title="Privacy, Terms & Trust" close={close}>
      <h3>Your PDFs stay private</h3>
      <p>
        Uploaded PDFs and extracted figures are stored privately per account (or locally in your
        browser in standalone mode). Paperloop never trains AI models on your private documents.
      </p>
      <h3>Public research attribution</h3>
      <p>
        Curated explainers summarize public academic papers with direct links to each original
        arXiv PDF and page citation. Always verify claims directly in the cited paper.
      </p>
      <h3>Full account deletion</h3>
      <p>
        Signed-in users can permanently delete their account, sessions, uploaded PDFs, figures,
        and community posts at any time from the Account menu.
      </p>
    </Modal>
  )
}
function Selector() {
  const { p, all, go, page, show } = useApp()
  return (
    <div className="selector row">
      <Thumb p={p} mini />
      <div className="grow">
        <span className="eyebrow">Selected paper</span>
        <div className="picker">
          <select
            aria-label="Selected paper"
            value={p.id}
            onChange={(e) =>
              go(
                page,
                all.find((a) => a.id === e.target.value),
              )
            }
          >
            {all.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Save paper={p} />
      {!p.private && (
        <button className="action" onClick={() => show('battle')}>
          <Scale />
          Compare
        </button>
      )}
    </div>
  )
}
function Compare() {
  const { p, all, show } = useApp(),
    suggested = {
      attention: 'bert',
      bert: 'attention',
      vit: 'resnet',
      resnet: 'vit',
      nerf: 'diffusion',
      diffusion: 'nerf',
      rag: 'bert',
      robot: 'vit',
    }
  const [a, setA] = useState(p),
    [b, setB] = useState(all.find((x) => x.id === suggested[p.id]) || all[1] || all[0])
  return (
    <Modal title="Compare papers" close={() => show('')}>
      <p>
        Compare tasks, datasets, evaluation metrics, compute, and limitations side-by-side across any
        curated or uploaded paper.
      </p>
      <div className="compare">
        {[a, b].map((v, i) => (
          <div key={i}>
            <Thumb p={v} />
            <select
              aria-label={'Comparison paper ' + (i + 1)}
              className="field"
              value={v.id}
              onChange={(e) => (i ? setB : setA)(all.find((x) => x.id === e.target.value))}
            >
              {all.map((x) => (
                <option key={x.id} value={x.id} disabled={x.id === (i ? a : b).id}>
                  {x.short}
                </option>
              ))}
            </select>
            <b>{v.title}</b>
          </div>
        ))}
        {[0, 3, 4, 6, 5].map((k) => (
          <React.Fragment key={k}>
            <span className="eyebrow">
              {['Approach & strengths', '', '', 'Datasets', 'Evaluation', '', 'Compute'][k] ||
                'Limitations'}
            </span>
            {[a, b].map((v) => (
              <div key={v.id}>
                <p>{v.notes?.[k]?.text || v.summary || 'Inspect paper notes for details.'}</p>
                {v.notes?.[k] && <Source p={v} i={k} />}
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </Modal>
  )
}
function Study() {
  const { p: base, go, state, show, askPrompt, setAskPrompt } = useApp()
  const [extra, addNotes] = useState([])
  useEffect(() => {
    let active = true
    if (!standalone && !base.private)
      request('excerpts/' + base.id)
        .then((rows) => {
          if (active) addNotes(rows)
        })
        .catch(() => {})
    return () => {
      active = false
    }
  }, [base.id])
  const p = extra.length ? { ...base, notes: [...base.notes, ...extra] } : base
  const [depth, change] = useState(0),
    [q, ask] = useState(''),
    [messages, setMessages] = useState([]),
    [waiting, wait] = useState(false),
    [live, connect] = useState(false),
    [summary, summarize] = useState(null),
    [error, err] = useState('')
  const depths = ['Beginner', 'Intermediate', 'Research']
  useEffect(() => {
    if (askPrompt) {
      ask(askPrompt)
      setAskPrompt('')
    }
  }, [askPrompt])
  const picks = p.private
    ? Array.from({ length: p.summaryCount }, (_, i) => i)
    : [
        [0, 4],
        [1, 3, 4],
        [2, 4, 5, 6],
      ][depth]
  const questions = [
    'What problem does this solve?',
    'How does it work?',
    'Which datasets were used?',
    'What are the limitations?',
  ]
  async function submit(question, kind = 'ask') {
    if (!question.trim() || waiting) return
    err('')
    wait(true)
    const local = retrieve(p, question, depth)
    try {
      let result = local
      if (live) {
        const evidence = extra.length
          ? extra
              .map((n, i) => ({ i: i + base.notes.length, n }))
              .filter((x) => [...local.refs, ...picks].some((k) => p.notes[k]?.page === x.n.page))
              .map((x) => x.i)
              .slice(0, 3)
          : []
        const indexes = [
          ...new Set([...local.refs, ...picks, ...evidence, ...p.notes.slice(0, 7).map((_, i) => i)]),
        ].slice(0, 9)
        result = await request('generate', 'POST', {
          kind,
          paper: p.id,
          question:
            kind === 'summary'
              ? 'Explain at ' + depths[depth] + ' level.'
              : question + ' (Depth: ' + depths[depth] + ')',
          indexes,
        })
      }
      if (kind === 'summary') {
        summarize(result)
        return
      }
      setMessages((m) => [{ question, ...result, live }, ...m])
      ask('')
    } catch (e) {
      err(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <Selector />
      <div className="two">
        <section className="panel">
          <div className="row between">
            <h2>Paper guide</h2>
            <PaperLink p={p} />
          </div>
          {!p.private ? (
            <div className="tabs">
              {depths.map((d, i) => (
                <button
                  className={depth === i ? 'on' : ''}
                  key={i}
                  onClick={() => {
                    change(i)
                    summarize(null)
                  }}
                >
                  {d}
                </button>
              ))}
            </div>
          ) : (
            <p>Automatically selected PDF excerpts. Check each statement in context.</p>
          )}
          <p className="muted">
            {p.private ? 'Private document' : 'Paperloop explanation · Paraphrased from the paper'}
          </p>
          {live && (
            <button
              className="action"
              disabled={waiting}
              onClick={() => submit('Summarize', 'summary')}
            >
              <Sparkles />
              Generate summary
            </button>
          )}
          {summary && (
            <div className="answer">
              <b>Model summary</b>
              <p>{summary.answer}</p>
              {summary.refs.map((i) => (
                <Source key={i} p={p} i={i} />
              ))}
            </div>
          )}
          {picks.map((i) => (
            <div className="insight" key={i}>
              <b>{p.notes[i].label}</b>
              <p>{p.notes[i].text}</p>
              <Source p={p} i={i} />
            </div>
          ))}
          <div className="row wrap">
            {p.slides?.length > 0 && (
              <button className="action" onClick={() => go('Discover', p)}>
                <Sparkles />
                Interactive explainer
              </button>
            )}
            <button className="action primary" onClick={() => go('Paper2Build')}>
              <Blocks />
              Build a project
            </button>
          </div>
        </section>
        <section className="panel ask">
          <div className="row">
            <Sparkles className="purple" />
            <h2>Ask this paper</h2>
          </div>
          <p>
            {live
              ? 'The connected model receives your question and selected excerpts. Verify claims with the linked sources.'
              : p.private
                ? 'Search extracted sentences from this PDF. Answers show the closest passage.'
                : extra.length
                  ? 'Search the source notes and ' + extra.length + ' locally indexed arXiv passages.'
                  : 'Local search returns relevant, source-linked notes. Try asking about data, methods or limitations.'}
          </p>
          {state.live && (
            <label className="check">
              <input
                type="checkbox"
                checked={live}
                onChange={() => (state.profile.email ? connect(!live) : show('account'))}
              />{' '}
              Use connected AI model
            </label>
          )}
          <div className="questions">
            {questions.map((x) => (
              <button key={x} onClick={() => submit(x)}>
                {x}
              </button>
            ))}
          </div>
          <form
            className="question row"
            onSubmit={(e) => {
              e.preventDefault()
              submit(q)
            }}
          >
            <input
              value={q}
              onChange={(e) => ask(e.target.value)}
              placeholder="Ask about this paper..."
              maxLength={1100}
              aria-label="Question"
            />
            <button disabled={!q.trim() || waiting} aria-label="Ask question">
              <ArrowUp />
            </button>
          </form>
          {waiting && <p>Checking the source…</p>}
          {error && <p className="error">{error}</p>}
          {messages.map((m, i) => (
            <div className="answer" key={i}>
              <b>{m.question}</b>
              <small>
                {m.live
                  ? 'Model answer'
                  : p.private || m.refs.some((j) => j >= base.notes.length)
                    ? 'PDF match'
                    : 'Local notes'}
              </small>
              <p>{m.answer}</p>
              {m.refs.map((j) => (
                <Source key={j} p={p} i={j} />
              ))}
            </div>
          ))}
        </section>
      </div>
    </>
  )
}
function Build() {
  const { p, data, level, setLevel, update, notify, shareProject, state, show, busy, go, codeContext } = useApp(),
    [buildTab, setBuildTab] = useState('studio'),
    [generated, save] = useState({}),
    [waiting, wait] = useState(false),
    [err, error] = useState('')
  useEffect(() => {
    if (codeContext) setBuildTab('studio')
  }, [codeContext])
  const key = p.id + '-' + level,
    project = data.projects[key],
    plan = project?.plan || generated[level] || planFor(p, level),
    done = project?.done || []
  async function start() {
    if (
      await update({ projects: { ...data.projects, [key]: { paper: p.id, level, plan, done: [] } } })
    )
      notify('Project started · Added to My projects')
  }
  async function mark(i) {
    await update({ projects: { ...data.projects, [key]: { ...project, done: toggle(done, i) } } })
  }
  async function generate() {
    if (!state.profile.email) {
      show('account')
      return
    }
    wait(true)
    error('')
    try {
      const newPlan = await request('generate', 'POST', {
        paper: p.id,
        kind: 'plan',
        question: levels[level],
        indexes: p.notes.slice(0, 7).map((_, i) => i),
      })
      save((s) => ({ ...s, [level]: newPlan }))
    } catch (e) {
      error(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <Selector />
      <div className="pw-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={buildTab === 'studio' ? 'active' : ''}
          onClick={() => setBuildTab('studio')}
        >
          Paper-to-Code Studio
        </button>
        <button
          type="button"
          className={buildTab === 'roadmap' ? 'active' : ''}
          onClick={() => setBuildTab('roadmap')}
        >
          Project Roadmap &amp; Milestones
        </button>
      </div>
      {buildTab === 'studio' ? (
        <Paper2CodeWorkspace
          key={p.id}
          paper={p}
          initialContext={codeContext}
          notify={notify}
          onAskAI={(paper, promptText) =>
            go('Research AI', paper, { askPrompt: promptText })
          }
        />
      ) : (
      <div className="buildGrid">
        <section>
          <h2>Choose a project</h2>
          <p>
            {p.private
              ? 'Project templates for your PDF.'
              : 'Three ways to put this research to work.'}
          </p>
          {levels.map((l, i) => {
            const existing = data.projects[p.id + '-' + i],
              a = existing?.plan || generated[i] || planFor(p, i)
            return (
              <button
                className={'idea ' + (level === i ? 'chosen' : '')}
                key={i}
                onClick={() => setLevel(i)}
              >
                <span className={'level l' + i}>{l}</span>
                <b>{a.title}</b>
                <p>{a.description}</p>
                {existing && <small>{existing.done.length} / 4 milestones</small>}
                <ChevronRight />
              </button>
            )
          })}
        </section>
        <section className="panel plan">
          <div className="row between">
            <span className="eyebrow">Project roadmap</span>
            <span className={'level l' + level}>{levels[level]}</span>
          </div>
          <h2>{plan.title}</h2>
          <p>{plan.description}</p>
          <div className="stack">
            {plan.stack.map((s, i) => (
              <span key={i}>{s}</span>
            ))}
          </div>
          <p>
            <b>Dataset</b> · {plan.dataset}
          </p>
          {plan.repo && /^https:\/\/github\.com\//.test(plan.repo) && (
            <a className="cite" href={plan.repo} target="_blank" rel="noreferrer">
              <Github /> Reference repository <ArrowUpRight />
            </a>
          )}
          <button className="cite" onClick={() => projectFile(p, plan, done)}>
            <Download />
            Export roadmap
          </button>
          {(['attention-0', 'nerf-0', 'diffusion-0', 'vit-0'].includes(key)) && (
            <button className="cite" onClick={() => show('lab')}>
              <FlaskConical />
              {key === 'attention-0'
                ? 'Try visualizer'
                : key === 'nerf-0'
                  ? 'Try ray sandbox'
                  : key === 'diffusion-0'
                    ? 'Try denoising lab'
                    : 'Try patch explorer'}
            </button>
          )}
          <div className="row between roadmap">
            <h3>Milestones</h3>
            {project && <b>{done.length * 25}% complete</b>}
          </div>
          {project && <progress max="4" value={done.length} />}
          {plan.steps.map((s, i) => (
            <button
              key={i}
              className={'step ' + (done.includes(i) ? 'done' : '')}
              onClick={() => mark(i)}
              disabled={!project || busy}
              aria-pressed={done.includes(i)}
            >
              <span>{done.includes(i) ? <Check size={16} /> : i + 1}</span>
              {s}
            </button>
          ))}
          <div className="row wrap">
            {!project ? (
              <button disabled={busy || waiting} className="action primary" onClick={start}>
                Start project <ArrowRight />
              </button>
            ) : p.private ? (
              <span className="muted">Private project · Progress saved</span>
            ) : (
              <button className="action primary" onClick={() => shareProject(project)}>
                <Share2 />
                Share progress
              </button>
            )}
            {project && p.id === challenge.p.id && level === 0 && (
              <button className="action" onClick={() => shareProject(project, true)}>
                <Trophy />
                Submit to challenge
              </button>
            )}
            {!project && state.live && (
              <button className="action" disabled={waiting} onClick={generate}>
                <Sparkles />
                {waiting ? 'Generating…' : 'Generate alternative'}
              </button>
            )}
          </div>
          {!project && state.live && (
            <p className="muted">
              Generating sends selected notes or PDF excerpts to the configured model.
            </p>
          )}
          {err && <p className="error">{err}</p>}
        </section>
      </div>
      )}
    </>
  )
}

function Library({ page }) {
  const { p, go, show, all, state, data, load, notify } = useApp()
  const projects = page === 'My projects',
    uploads = page === 'My uploads',
    history = page === 'History'
  const list = projects
    ? Object.values(data.projects).reverse()
    : uploads
      ? state.files
      : data[history ? 'history' : 'saved'].map((id) => all.find((a) => a.id === id)).filter(Boolean)
  async function remove(a) {
    if (!confirm('Delete this private PDF and all of its saved roadmaps?')) return
    try {
      await request('pdf/' + a.id, 'DELETE')
      if (a.id === p.id) go('My uploads', papers[0])
      await load()
      notify('Document removed')
    } catch (e) {
      notify(e.message)
    }
  }
  return (
    <section className="library panel">
      <div className="row between">
        <h3>
          {list.length} {projects ? 'project' : uploads ? 'upload' : 'paper'}
          {list.length === 1 ? '' : 's'}
        </h3>
        {projects && (
          <button className="action" onClick={() => go('Paper2Build')}>
            <Plus />
            New project
          </button>
        )}
      </div>
      {!list.length && (
        <div className="empty">
          <LibraryBig />
          <h2>
            {projects ? 'Start a project' : uploads ? 'Add your first paper' : 'No papers here yet'}
          </h2>
          <p>
            {projects
              ? 'Pick a roadmap to track milestones here.'
              : uploads
                ? 'Upload a PDF to explore its text privately.'
                : 'Use the bookmark icon to collect research for later.'}
          </p>
          <button
            className="action primary"
            onClick={() =>
              projects ? go('Paper2Build') : uploads ? show('upload') : go('Discover', papers[0])
            }
          >
            {projects ? 'Explore projects' : uploads ? 'Upload PDF' : 'Discover papers'}
          </button>
        </div>
      )}
      {list.map((a) =>
        projects ? (
          <button
            key={a.paper + a.level}
            className="projectRow"
            onClick={() =>
              go(
                'Paper2Build',
                all.find((x) => x.id === a.paper),
                { level: a.level },
              )
            }
          >
            <Thumb p={all.find((x) => x.id === a.paper)} />
            <div>
              <b>{a.plan.title}</b>
              <small>
                {levels[a.level]} · {a.done.length} of 4 milestones
              </small>
              <progress max="4" value={a.done.length} />
            </div>
            <ChevronRight />
          </button>
        ) : (
          <PaperRow key={a.id} paper={a} onClick={() => go('Discover', a)}>
            <Save paper={a} />
            {uploads && (
              <IconBtn title="Delete PDF" onClick={() => remove(a)}>
                <Trash2 />
              </IconBtn>
            )}
          </PaperRow>
        ),
      )}
    </section>
  )
}
function PostList({ list }) {
  const { go, set, notify } = useApp()
  async function remove(id) {
    if (!confirm('Delete your post?')) return
    try {
      const posts = await request('posts/' + id, 'DELETE')
      set((s) => ({ ...s, posts }))
    } catch (e) {
      notify(e.message)
    }
  }
  return (
    <div className="posts">
      {!list.length && <p>No posts yet. Be the first to share your work.</p>}
      {list.map((a) => (
        <article key={a.id}>
          <div className="row">
            <span className="avatar">{initials(a.name)}</span>
            <div>
              <b>{a.name}</b>
              <small>
                {a.topic} ·{' '}
                {a.sample
                  ? 'Example post'
                  : new Date(a.created * 1000).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
              </small>
            </div>
            <span className="grow" />
            {!!a.mine && (
              <IconBtn title="Delete post" onClick={() => remove(a.id)}>
                <Trash2 />
              </IconBtn>
            )}
          </div>
          {a.project && (
            <h3>
              {a.challenge && <Trophy size={16} />} {a.project}
            </h3>
          )}
          <p>{a.body}</p>
          {a.link && /^https:\/\//.test(a.link) && (
            <a className="cite" href={a.link} target="_blank" rel="noreferrer nofollow">
              View implementation <ExternalLink />
            </a>
          )}
          <button
            className="postPaper"
            onClick={() =>
              go(
                'Discover',
                papers.find((p) => p.id === a.paper),
              )
            }
          >
            <FileText />
            {papers.find((p) => p.id === a.paper)?.title}
            <ArrowUpRight />
          </button>
        </article>
      ))}
    </div>
  )
}
function Discussion({ list, paper, topic }) {
  const { show, compose } = useApp()
  return (
    <>
      <button
        className="writePost"
        onClick={() => {
          compose({
            paper: paper.id,
            topic: topic || paper.topics[0],
            body: '',
            link: '',
            project: '',
            challenge: '',
          })
          show('post')
        }}
      >
        <MessageCircle />
        Start a discussion <Plus />
      </button>
      <PostList list={list} />
    </>
  )
}
function Community() {
  const { data, p, update, posts, set, notify } = useApp(),
    [group, pick] = useState('All topics')
  const filtered = posts.filter((a) => group === 'All topics' || a.topic === group)
  async function refresh() {
    try {
      const fresh = await request('posts')
      set((s) => ({ ...s, posts: fresh }))
    } catch (e) {
      notify(e.message)
    }
  }
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 30000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="discover community">
      <section className="panel">
        <div className="row between">
          <h2>MIT Bengaluru</h2>
          <IconBtn title="Refresh posts" onClick={refresh}>
            <RefreshCw />
          </IconBtn>
        </div>
        <p>
          {standalone
            ? 'Local demo · Your posts stay in this browser.'
            : 'Campus discussions, project updates and weekly submissions.'}
        </p>
        <div className="chips">
          {['All topics', ...groups].map((g) => (
            <button key={g} onClick={() => pick(g)} className={group === g ? 'selected' : ''}>
              {g}
            </button>
          ))}
        </div>
        <Discussion list={filtered} paper={p} topic={group === 'All topics' ? null : group} />
      </section>
      <section>
        <ChallengeTile />
        <div className="panel groupPanel">
          <h3>Campus groups</h3>
          {groups.map((g) => {
            const joined = data.groups.includes(g)
            return (
              <div className="row between" key={g}>
                <button onClick={() => pick(g)}>{g}</button>
                <button
                  className={'join ' + (joined ? 'in' : '')}
                  onClick={async () => {
                    if (await update({ groups: toggle(data.groups, g) })) {
                      notify((joined ? 'Left ' : 'Joined ') + g)
                      if (!joined) pick(g)
                    }
                  }}
                >
                  {joined ? <Check /> : <Plus />}
                  {joined ? 'Joined' : 'Join'}
                </button>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
function PostEditor({ draft }) {
  const { state, show, set, notify } = useApp(),
    [post, edit] = useState(draft),
    [error, err] = useState(''),
    [pending, wait] = useState(false)
  const change = (k, v) => edit((a) => ({ ...a, [k]: v }))
  async function send(e) {
    e.preventDefault()
    wait(true)
    try {
      const posts = await request('posts', 'POST', post)
      set((s) => ({ ...s, posts }))
      show('')
      notify(standalone ? 'Post added locally' : 'Shared with the campus')
    } catch (e) {
      err(e.message)
    } finally {
      wait(false)
    }
  }
  if (!standalone && !state.profile.email) return <Account after="post" />
  return (
    <Modal
      title={
        post.challenge
          ? 'Submit to challenge'
          : post.project
            ? 'Share progress'
            : 'Start a discussion'
      }
      close={() => show('')}
    >
      <form onSubmit={send}>
        <label>
          Paper
          <select
            className="field"
            value={post.paper}
            disabled={!!post.project}
            onChange={(e) => change('paper', e.target.value)}
          >
            {papers.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Group
          <select
            className="field"
            value={post.topic}
            onChange={(e) => change('topic', e.target.value)}
          >
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        {post.project && <h3>{post.project}</h3>}
        <label>
          Message
          <textarea
            autoFocus
            className="field"
            required
            value={post.body}
            maxLength={1400}
            placeholder="What did you learn, build or get stuck on?"
            onChange={(e) => change('body', e.target.value)}
          />
        </label>
        <label>
          Repository or demo link (optional)
          <input
            type="url"
            pattern="https://.*"
            placeholder="https://github.com/..."
            className="field"
            value={post.link}
            maxLength={500}
            onChange={(e) => change('link', e.target.value)}
          />
        </label>
        <p>
          {standalone
            ? 'This post is only visible on this device.'
            : 'Your display name, message and link will be visible to everyone on this server.'}
        </p>
        {error && <p className="error">{error}</p>}
        <button disabled={!post.body.trim() || pending} className="action primary">
          <Send />
          {standalone ? 'Post locally' : 'Publish post'}
        </button>
      </form>
    </Modal>
  )
}
function Account({ after = '', initialMode = 'register' }) {
  const { state, show, load, notify } = useApp(),
    [mode, choose] = useState(initialMode),
    [showPw, setShowPw] = useState(false),
    [error, err] = useState(''),
    [waiting, wait] = useState(false)
  const signed = !!state.profile.email
  useEffect(() => {
    choose(initialMode)
    err('')
  }, [initialMode])
  async function submit(e) {
    e.preventDefault()
    wait(true)
    err('')
    try {
      const data = Object.fromEntries(new FormData(e.target))
      if (signed) {
        await request('logout', 'POST')
        notify('Signed out')
      } else {
        if (mode === 'register' && data.confirmPassword !== undefined && data.password !== data.confirmPassword) {
          throw Error('Passwords do not match.')
        }
        await request('auth', 'POST', { ...data, mode })
        notify(mode === 'register' ? 'Account created · Welcome to Paperloop!' : 'Welcome back!')
      }
      await load()
      show(after)
    } catch (e) {
      err(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal
      title={
        signed
          ? 'Your account'
          : after
            ? 'Sign in to post'
            : mode === 'register'
              ? 'Create your Paperloop account'
              : 'Sign in to Paperloop'
      }
      close={() => show('')}
    >
      <form onSubmit={submit}>
        {signed ? (
          <div style={{ display: 'grid', gap: 6, padding: '8px 0' }}>
            <h3 style={{ margin: 0 }}>{state.profile.name}</h3>
            <p style={{ margin: 0 }}>{state.profile.email}</p>
            {standalone && (
              <small style={{ color: '#737373' }}>
                Saved locally in this browser · Bookmarks &amp; projects synced to this profile.
              </small>
            )}
          </div>
        ) : (
          <>
            <div className="tabs">
              <button
                type="button"
                className={mode === 'register' ? 'on' : ''}
                onClick={() => {
                  choose('register')
                  err('')
                }}
              >
                Create account
              </button>
              <button
                type="button"
                className={mode === 'login' ? 'on' : ''}
                onClick={() => {
                  choose('login')
                  err('')
                }}
              >
                Sign in
              </button>
            </div>
            <p>
              {mode === 'register'
                ? 'Save your bookmarks, Deep Lectures, Paper-to-Code progress, and uploaded papers.'
                : 'Sign in to load your saved papers, bookmarks, and projects.'}
            </p>
            {mode === 'register' && (
              <label>
                Full name
                <input
                  required
                  className="field"
                  name="name"
                  maxLength={44}
                  placeholder="Ada Lovelace"
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              Email
              <input
                className="field"
                type="email"
                name="email"
                required
                placeholder="you@university.edu"
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <div className="field" style={{ display: 'flex', alignItems: 'center', paddingRight: 6 }}>
                <input
                  style={{ flex: 1, border: 0, background: 'transparent', outline: 'none', color: 'inherit' }}
                  type={showPw ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder="At least 8 characters"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPw((v) => !v)}
                  style={{ padding: 4, color: 'inherit', opacity: 0.7 }}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            {mode === 'register' && (
              <label>
                Confirm password
                <input
                  className="field"
                  type={showPw ? 'text' : 'password'}
                  name="confirmPassword"
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                />
              </label>
            )}
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className="action primary" disabled={waiting}>
          {signed ? 'Sign out' : mode === 'register' ? 'Create account' : 'Sign in'}
          <ArrowRight />
        </button>
        {signed && (
          <button
            type="button"
            className="action"
            style={{ color: '#dc2626', borderColor: '#fecaca', marginTop: 10 }}
            onClick={async () => {
              if (!confirm('Permanently delete your account, PDFs, figures, and posts?')) return
              try {
                await request('account', 'DELETE')
                await load()
                notify('Account deleted')
                show('')
              } catch (ex) {
                err(ex.message)
              }
            }}
          >
            <Trash2 />
            Delete account & all PDFs
          </button>
        )}
      </form>
    </Modal>
  )
}
function UploadPaper({ initialArxiv = '' }) {
  const { show, set, go, notify, setPrefillArxiv } = useApp(),
    [tab, setTab] = useState(standalone ? 'pdf' : 'arxiv'),
    [arxivInput, setArxivInput] = useState(initialArxiv),
    [error, err] = useState(''),
    [waiting, wait] = useState(false),
    [stage, setStage] = useState('')
  async function submit(e) {
    e.preventDefault()
    err('')
    wait(true)
    try {
      let paper
      if (tab === 'arxiv') {
        setStage('Fetching arXiv metadata & PDF…')
        paper = await request('import/arxiv', 'POST', { input: arxivInput })
      } else {
        const data = new FormData(e.target)
        if (data.get('file').size > 12 * 1024 * 1024) {
          err('The file must be 12 MB or smaller.')
          wait(false)
          return
        }
        setStage('Extracting layout, figures & building diagrams…')
        paper = await request('upload', 'POST', data)
      }
      setPrefillArxiv?.('')
      set((s) => ({ ...s, files: [paper, ...s.files] }))
      go(paper.slides?.length ? 'Discover' : 'Research AI', paper)
      notify('Paper analyzed · Interactive explainer ready')
    } catch (e) {
      err(e.message)
    } finally {
      wait(false)
      setStage('')
    }
  }
  return (
    <Modal title="Add paper" close={() => show('')}>
      {!standalone && (
        <div className="tabs" style={{ marginBottom: 14 }}>
          <button type="button" className={tab === 'arxiv' ? 'on' : ''} onClick={() => { setTab('arxiv'); err('') }}>
            Import arXiv URL
          </button>
          <button type="button" className={tab === 'pdf' ? 'on' : ''} onClick={() => { setTab('pdf'); err('') }}>
            Upload PDF
          </button>
        </div>
      )}
      <form onSubmit={submit}>
        {tab === 'arxiv' && !standalone ? (
          <>
            <p>
              Paste any arXiv URL or ID. Paperloop fetches the PDF, metadata, vector figures, and
              builds an interactive diagram explainer automatically.
            </p>
            <label>
              arXiv URL or ID
              <input
                autoFocus
                className="field"
                required
                placeholder="https://arxiv.org/abs/2501.12948 or 1706.03762"
                value={arxivInput}
                onChange={(e) => setArxivInput(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <p>
              Choose a text-based PDF, up to 12 MB and 80 pages.{' '}
              {standalone
                ? 'The PDF stays in this browser.'
                : 'The PDF stays in your private server library.'}{' '}
              Scanned pages need OCR first.
            </p>
            <label className="drop">
              <FileUp />
              <input type="file" required accept=".pdf,application/pdf" name="file" />
            </label>
            <label>
              Title (optional)
              <input name="title" className="field" maxLength={160} placeholder="Use the PDF’s title" />
            </label>
          </>
        )}
        {stage && <p className="muted">{stage}</p>}
        {error && <p className="error">{error}</p>}
        <button className="action primary" disabled={waiting}>
          {waiting ? 'Analyzing paper…' : tab === 'arxiv' && !standalone ? 'Import & explain' : 'Upload and explain'}
          <ArrowRight />
        </button>
      </form>
    </Modal>
  )
}
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="loading" role="alert">
          <Logo />
          <p>Something went wrong while rendering Paperloop.</p>
          <button className="action primary" onClick={() => location.reload()}>
            Reload Paperloop
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)

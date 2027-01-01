import React, { useState, useEffect, useRef } from 'react'
import { AttentionScene } from './diagrams/AttentionScenes'
import { CuratedScene } from './diagrams/CuratedScenes'
import TeamSection from './TeamSection'
import { standalone, request } from './data'
import './landing.css'

// Crisp Phosphor-style stroke icons (20x20, uniform 1.75 stroke weight)
const IconArrowRight = () => (
  <svg width="16" height="16" viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round">
    <line x1="40" y1="128" x2="216" y2="128" />
    <polyline points="144 56 216 128 144 200" />
  </svg>
)
const IconUpload = () => (
  <svg width="16" height="16" viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round">
    <path d="M216 152v56a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8v-56" />
    <polyline points="88 88 128 48 168 88" />
    <line x1="128" y1="48" x2="128" y2="160" />
  </svg>
)
const IconArrowUpRight = () => (
  <svg width="14" height="14" viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round">
    <line x1="64" y1="192" x2="192" y2="64" />
    <polyline points="88 64 192 64 192 168" />
  </svg>
)
const IconPlus = ({ open }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 256 256"
    fill="none"
    stroke="currentColor"
    strokeWidth="20"
    strokeLinecap="round"
    style={{ transform: open ? 'rotate(45deg)' : 'rotate(0deg)', transition: 'transform 500ms cubic-bezier(0.22,1,0.36,1)' }}
  >
    <line x1="40" y1="128" x2="216" y2="128" />
    <line x1="128" y1="40" x2="128" y2="216" />
  </svg>
)

const DEMO_TABS = [
  { id: 'attention', label: 'Transformer', venue: 'NeurIPS 2017' },
  { id: 'robot', label: 'RT 1', venue: 'arXiv 2022' },
  { id: 'nerf', label: 'NeRF', venue: 'ECCV 2020' },
  { id: 'bert', label: 'BERT', venue: 'NAACL 2019' },
]

const TAGLINE_WORDS =
  'Stop pausing videos to trace one equation. Click the mechanism, inspect the original figure, and jump straight to the page.'.split(' ')

const FAQ_ITEMS = [
  {
    q: 'Does Paperloop work on any arXiv paper or uploaded PDF?',
    a: 'Yes. Paste any arXiv URL or identifier, or upload a text based English PDF up to 12 MB and 80 pages. Paperloop extracts columns in reading order, crops figures, and builds interactive diagram slides automatically.',
  },
  {
    q: 'Do I need an account or an API key to try it?',
    a: 'No account and no API key are required. All eight curated papers, interactive diagrams, PDF extraction, browser narration, and WebM reel export work directly out of the box.',
  },
  {
    q: 'How is this different from ordinary summary videos?',
    a: 'Instead of rendering a flat video that talks past the math, every card is an interactive HTML, SVG, or Canvas diagram. Click tokens to inspect weights, scrub ray positions, toggle skip paths, and verify every claim against its original PDF page.',
  },
  {
    q: 'Are my uploaded PDFs kept private?',
    a: 'Yes. On the server edition, every PDF and extracted figure is scoped strictly to your session and never used to train models. You can delete individual PDFs or your entire account at any time. In standalone offline mode, PDFs remain inside your browser.',
  },
  {
    q: 'Can Paperloop pull real figures from vector academic diagrams?',
    a: 'Yes. On the server edition, PyMuPDF detects caption regions and renders high resolution PNG crops of both vector drawings and embedded raster figures so architecture charts stay sharp.',
  },
  {
    q: 'How does voice narration avoid cutting sentences off?',
    a: 'Voice narration breaks each slide explanation into natural sentence chunks and waits for the final sentence to finish before advancing to the next diagram slide. Optional OpenAI compatible studio voices are supported when configured.',
  },
  {
    q: 'Can I share an explainer with classmates or on social feeds?',
    a: 'Yes. Every curated paper includes a shareable preview page with a generated social card image, a downloadable Markdown slide deck, and a local WebM clip recorder with no screen share permissions required.',
  },
]

function RevealSection({ className = '', children, id }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          obs.disconnect()
        }
      },
      { threshold: 0.12 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <section id={id} ref={ref} className={`lp-reveal ${shown ? 'is-visible' : ''} ${className}`}>
      {children}
    </section>
  )
}

function TaglineReveal() {
  const wrapRef = useRef(null)
  const [litCount, setLitCount] = useState(0)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (mq?.matches) {
      setLitCount(TAGLINE_WORDS.length)
      return
    }
    let raf = 0
    const update = () => {
      const el = wrapRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight
      // Progress smoothly from entering bottom 85% to passing top 28%
      const raw = (vh * 0.85 - rect.top) / (vh * 0.55 + rect.height * 0.45)
      const clamped = Math.min(1, Math.max(0, raw))
      setLitCount(Math.round(clamped * TAGLINE_WORDS.length))
    }
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <section className="lp-tagline-sec" ref={wrapRef} aria-label="Core benefit">
      <p className="lp-tagline-text heading-2">
        {TAGLINE_WORDS.map((word, i) => (
          <span key={i} className={i < litCount ? 'lp-word lit' : 'lp-word'}>
            {word}{' '}
          </span>
        ))}
      </p>
    </section>
  )
}

const IconSun = () => (
  <svg width="16" height="16" viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="128" cy="128" r="56" />
    <line x1="128" y1="24" x2="128" y2="44" />
    <line x1="128" y1="212" x2="128" y2="232" />
    <line x1="24" y1="128" x2="44" y2="128" />
    <line x1="212" y1="128" x2="232" y2="128" />
    <line x1="54.4" y1="54.4" x2="68.6" y2="68.6" />
    <line x1="187.4" y1="187.4" x2="201.6" y2="201.6" />
    <line x1="54.4" y1="201.6" x2="68.6" y2="187.4" />
    <line x1="187.4" y1="68.6" x2="201.6" y2="54.4" />
  </svg>
)
const IconMoon = () => (
  <svg width="16" height="16" viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round">
    <path d="M210.69 158.18A96.78 96.78 0 0 1 192 160 96.08 96.08 0 0 1 96 64a96.78 96.78 0 0 1 1.82-18.69 8 8 0 0 0-9.95-9.2A104 104 0 1 0 219.89 168.13a8 8 0 0 0-9.2-9.95Z" />
  </svg>
)

export default function Landing({
  papers,
  theme,
  profile,
  onToggleTheme,
  onOpenAuth,
  onOpenApp,
  onSelectPaper,
  onImportArxiv,
  onUploadPdf,
}) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [demoTab, setDemoTab] = useState('attention')
  const [openFaq, setOpenFaq] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [trending, setTrending] = useState([])
  const fileRef = useRef(null)
  const heroInputRef = useRef(null)

  useEffect(() => {
    if (standalone) return
    request('trending')
      .then((d) => setTrending(d.items || []))
      .catch(() => {})
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!input.trim()) {
      setErr('Enter an arXiv URL or ID such as 2501.12948.')
      return
    }
    if (standalone) {
      setErr('Direct arXiv import runs on the Paperloop server. Upload a PDF locally or open any curated explainer below.')
      return
    }
    if (busy) return
    setErr('')
    setBusy(true)
    try {
      await onImportArxiv(input.trim())
    } catch (ex) {
      setErr(ex.message || 'Could not load that paper. Check the arXiv ID and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setErr('')
    setBusy(true)
    try {
      await onUploadPdf(file)
    } catch (ex) {
      setErr(ex.message || 'Upload failed. Choose an unlocked text based PDF under 12 MB.')
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  const activeDemo = DEMO_TABS.find((t) => t.id === demoTab) || DEMO_TABS[0]

  const scrollToSection = (e, id) => {
    e.preventDefault()
    setMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="lp-root">
      <a href="#main-content" className="lp-skip" onClick={(e) => scrollToSection(e, 'main-content')}>
        Skip to content
      </a>

      {/* B7 Floating translucent navigation pill */}
      <header className="lp-nav-wrap">
        <nav className="lp-nav" aria-label="Primary navigation">
          <button type="button" className="lp-logo" onClick={() => onOpenApp('Discover')}>
            <svg viewBox="0 0 40 40" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
              <path d="M6 23 21 8a7 7 0 0 1 10 10L16 33a4.5 4.5 0 0 1-6-6L25 12" />
              <path d="m14 26 15-15a4 4 0 0 1 6 6L20 32M26 14 11 29a4 4 0 1 1-6-6L20 8" />
            </svg>
            <span className="title-4">Paperloop</span>
          </button>

          <div className="lp-nav-links">
            <a href="#benefits" className="title-4" onClick={(e) => scrollToSection(e, 'benefits')}>Benefits</a>
            <a href="#how" className="title-4" onClick={(e) => scrollToSection(e, 'how')}>How it works</a>
            <a href="#catalog" className="title-4" onClick={(e) => scrollToSection(e, 'catalog')}>Catalog</a>
            <a href="#team" className="title-4" onClick={(e) => scrollToSection(e, 'team')}>Team</a>
            <a href="#faq" className="title-4" onClick={(e) => scrollToSection(e, 'faq')}>FAQ</a>
          </div>

          <button
            type="button"
            className="lp-theme-btn"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <IconSun /> : <IconMoon />}
          </button>

          {profile?.email ? (
            <button
              type="button"
              className="lp-btn-ghost button-sm"
              onClick={() => onOpenAuth?.('login')}
              title={profile.email}
            >
              {profile.name}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="lp-btn-ghost button-sm"
                onClick={() => onOpenAuth?.('login')}
              >
                Sign in
              </button>
              <button
                type="button"
                className="lp-btn-accent button-sm"
                onClick={() => onOpenAuth?.('register')}
              >
                Sign up
              </button>
            </>
          )}

          <button type="button" className="lp-btn-sm button-sm" onClick={() => onOpenApp('Discover')}>
            Open app
          </button>

          <button
            type="button"
            className={`lp-burger ${menuOpen ? 'open' : ''}`}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
          </button>
        </nav>
      </header>

      {/* B7 Full height mobile menu with staggered entrance */}
      {menuOpen && (
        <div className="lp-mobile-menu" role="dialog" aria-label="Navigation menu">
          <div className="lp-mobile-links">
            {[
              ['Benefits', '#benefits'],
              ['How it works', '#how'],
              ['Catalog', '#catalog'],
              ['Team', '#team'],
              ['FAQ', '#faq'],
            ].map(([label, href], i) => (
              <a
                key={label}
                href={href}
                className="heading-4"
                style={{ animationDelay: `${i * 60}ms` }}
                onClick={(e) => scrollToSection(e, href.slice(1))}
              >
                {label}
              </a>
            ))}
            {!profile?.email ? (
              <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  className="lp-btn-ghost button-md"
                  onClick={() => {
                    setMenuOpen(false)
                    onOpenAuth?.('login')
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className="lp-btn-accent button-md"
                  onClick={() => {
                    setMenuOpen(false)
                    onOpenAuth?.('register')
                  }}
                >
                  Sign up
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="lp-btn-ghost button-md"
                style={{ marginTop: 12 }}
                onClick={() => {
                  setMenuOpen(false)
                  onOpenAuth?.('login')
                }}
              >
                Account ({profile.name})
              </button>
            )}
            <button
              type="button"
              className="lp-btn-primary button-md"
              style={{ animationDelay: '240ms', marginTop: 12 }}
              onClick={() => {
                setMenuOpen(false)
                onOpenApp('Discover')
              }}
            >
              Open workspace <IconArrowRight />
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="lp-main">
        {/* Band 1: Warm Obsidian Blueprint Grid — Hero + Interactive Showcase */}
        <div className="lp-band lp-band-blueprint">
          <div className="lp-band-inner">
            <section className="lp-hero">
          <h1 className="heading-1 lp-hero-title">
            Read papers with working diagrams
            <br />
            instead of passive summaries
          </h1>
          <p className="body-3 lp-hero-sub">
            Paste any arXiv URL or drop a PDF. Paperloop extracts figures, builds interactive
            schematics, and walks through every step with synced narration.
          </p>

          <form className="lp-ingest" onSubmit={handleSubmit} noValidate>
            <div className="lp-input-outer">
              <input
                ref={heroInputRef}
                type="text"
                className="body-6"
                placeholder="Paste arXiv URL or ID such as 2501.12948"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  if (err) setErr('')
                }}
                disabled={busy}
                aria-label="arXiv URL or ID"
              />
              <button type="submit" className="lp-btn-primary button-md" disabled={busy}>
                {busy ? 'Parsing paper' : 'Open paper'}
                <IconArrowRight />
              </button>
            </div>
            <button
              type="button"
              className="lp-btn-secondary button-sm"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <IconUpload />
              Upload PDF
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,application/pdf"
              hidden
              onChange={handleFile}
            />
          </form>

          {err ? (
            <p className="caption-2 lp-error" role="alert">
              {err}
            </p>
          ) : (
            <p className="caption-2 lp-proof">
              Eight landmark papers ready right now. No account or credit card required.
            </p>
          )}

          {/* Hero Visual: live 4 tab interactive product window */}
          <div className="lp-showcase">
            <div className="lp-window">
              <div className="lp-window-head">
                <div className="lp-tabs" role="tablist" aria-label="Interactive paper examples">
                  {DEMO_TABS.map((tab, i) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={demoTab === tab.id}
                      className={`title-4 lp-tab ${demoTab === tab.id ? 'active' : ''}`}
                      onClick={() => setDemoTab(tab.id)}
                    >
                      <span className="lp-mono caption-4">0{i + 1}</span>
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="caption-1 lp-window-link"
                  onClick={() =>
                    onSelectPaper(papers.find((p) => p.id === demoTab) || papers[0])
                  }
                >
                  Open full explainer ({activeDemo.venue})
                  <IconArrowUpRight />
                </button>
              </div>
              <div className="lp-window-stage-wrap">
                <div className="lp-window-stage">
                  {demoTab === 'attention' ? (
                    <AttentionScene slideIndex={0} progress={0.22} />
                  ) : demoTab === 'robot' ? (
                    <CuratedScene paperId="robot" slideIndex={0} progress={0.55} />
                  ) : demoTab === 'nerf' ? (
                    <CuratedScene paperId="nerf" slideIndex={2} progress={0.5} />
                  ) : (
                    <CuratedScene paperId="bert" slideIndex={1} progress={0.2} />
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
          </div>
        </div>

        {/* Band 2: Elevated Charcoal — Mandatory Word-by-Word Tagline Reveal */}
        <div className="lp-band lp-band-charcoal">
          <div className="lp-band-inner">
            <TaglineReveal />
          </div>
        </div>

        {/* Band 3: Warm Obsidian — Zig-Zag Benefits */}
        <div className="lp-band lp-band-obsidian">
          <div className="lp-band-inner">
            <RevealSection id="benefits" className="lp-section">
          <div className="lp-sec-header">
            <h2 className="heading-3">Built for checking every claim in context</h2>
            <p className="body-3 lp-muted">
              Every diagram ties directly back to the exact PDF page so you never guess where a
              number came from.
            </p>
          </div>

          <div className="lp-zigzag">
            <article className="lp-zz-card">
              <div className="lp-zz-copy">
                <span className="caption-3 lp-mono lp-accent-text">01 · Figures</span>
                <h3 className="heading-5">Real figures extracted straight from your PDF</h3>
                <p className="body-3 lp-muted">
                  PyMuPDF preserves two column academic reading order and crops vector diagrams
                  above each caption alongside embedded raster images.
                </p>
                <div className="lp-metric-row">
                  <div>
                    <strong className="title-1 lp-mono">80</strong>
                    <span className="caption-5 lp-muted">Max pages per PDF</span>
                  </div>
                  <div>
                    <strong className="title-1 lp-mono">12 MB</strong>
                    <span className="caption-5 lp-muted">Upload limit</span>
                  </div>
                  <div>
                    <strong className="title-1 lp-mono">6</strong>
                    <span className="caption-5 lp-muted">Figures cropped</span>
                  </div>
                </div>
              </div>
              <div className="lp-zz-visual">
                <AttentionScene slideIndex={2} progress={0.25} />
              </div>
            </article>

            <article className="lp-zz-card lp-zz-reverse">
              <div className="lp-zz-visual">
                <CuratedScene paperId="resnet" slideIndex={1} progress={0.5} />
              </div>
              <div className="lp-zz-copy">
                <span className="caption-3 lp-mono lp-accent-text">02 · Narration</span>
                <h3 className="heading-5">Interactive schematics paired with natural narration</h3>
                <p className="body-3 lp-muted">
                  Sentence chunked voiceover waits for each explanation to finish before advancing.
                  Toggle skip paths, move camera rays, or adjust attention temperature while you
                  listen.
                </p>
                <div className="lp-tag-list">
                  <span className="caption-4 lp-chip">Word level captions</span>
                  <span className="caption-4 lp-chip">Slide chimes</span>
                  <span className="caption-4 lp-chip">Quick checks</span>
                  <span className="caption-4 lp-chip">Studio TTS ready</span>
                </div>
              </div>
            </article>
          </div>
        </RevealSection>
          </div>
        </div>

        {/* Band 4: Elevated Charcoal — How it works */}
        <div className="lp-band lp-band-charcoal">
          <div className="lp-band-inner">
            <RevealSection id="how" className="lp-section">
          <div className="lp-sec-header">
            <h2 className="heading-3">Three steps from link to working mental model</h2>
          </div>
          <div className="lp-steps">
            <article className="lp-step-card">
              <span className="caption-3 lp-mono lp-accent-text">Step 1</span>
              <h3 className="title-1">Paste an arXiv link or upload a PDF</h3>
              <p className="body-6 lp-muted">
                Import metadata, authors, and original text automatically, or drop any private
                paper from disk.
              </p>
            </article>
            <article className="lp-step-card">
              <span className="caption-3 lp-mono lp-accent-text">Step 2</span>
              <h3 className="title-1">Explore diagrams, voice, and citations</h3>
              <p className="body-6 lp-muted">
                Scrub through segmented slides, ask source grounded questions in Research AI, and
                verify every number on its page.
              </p>
            </article>
            <article className="lp-step-card">
              <span className="caption-3 lp-mono lp-accent-text">Step 3</span>
              <h3 className="title-1">Share reels or start building</h3>
              <p className="body-6 lp-muted">
                Export a WebM clip, download Markdown slide decks, or open a four milestone
                Paper2Build roadmap.
              </p>
            </article>
          </div>
        </RevealSection>
          </div>
        </div>

        {/* Band 5: Warm Obsidian — Catalog & Fresh on arXiv */}
        <div className="lp-band lp-band-obsidian">
          <div className="lp-band-inner">
            <RevealSection id="catalog" className="lp-section">
          <div className="lp-sec-row">
            <h2 className="heading-4">Curated paper library</h2>
            <span className="caption-2 lp-muted">{papers.length} papers ready to explore</span>
          </div>
          <div className="lp-list-frame">
            <div className="lp-row lp-row-head caption-3">
              <span>Paper</span>
              <span>Authors</span>
              <span>Venue</span>
              <span>Slides</span>
              <span />
            </div>
            {papers.map((p) => (
              <React.Fragment key={p.id}>
                <div className="lp-divider" aria-hidden="true" />
                <button type="button" className="lp-row" onClick={() => onSelectPaper(p)}>
                  <span className="body-5 lp-ellipsis lp-white">{p.title}</span>
                  <span className="body-6 lp-ellipsis lp-muted">{p.by}</span>
                  <span className="caption-4 lp-mono lp-muted">
                    {p.venue} {p.year}
                  </span>
                  <span className="caption-4 lp-mono lp-muted">{p.slides.length} slides</span>
                  <span className="button-Xsm lp-row-action">
                    Open <IconArrowRight />
                  </span>
                </button>
              </React.Fragment>
            ))}
          </div>
        </RevealSection>

        {/* Live arXiv Feed */}
        {trending.length > 0 && (
          <RevealSection className="lp-section">
            <div className="lp-sec-row">
              <h2 className="heading-4">Fresh on arXiv</h2>
              <button
                type="button"
                className="button-sm lp-ghost-link"
                onClick={() => onOpenApp('Scroll')}
              >
                Open Scroll feed <IconArrowRight />
              </button>
            </div>
            <div className="lp-list-frame">
              {trending.slice(0, 4).map((t, i) => (
                <React.Fragment key={t.arxiv}>
                  {i > 0 && <div className="lp-divider" aria-hidden="true" />}
                  <button
                    type="button"
                    className="lp-row"
                    onClick={() => onImportArxiv(t.arxiv)}
                    disabled={busy}
                  >
                    <span className="body-5 lp-ellipsis lp-white">{t.title}</span>
                    <span className="body-6 lp-ellipsis lp-muted">{t.by}</span>
                    <span className="caption-4 lp-mono lp-muted">{t.category}</span>
                    <span className="caption-4 lp-mono lp-muted">{t.arxiv}</span>
                    <span className="button-Xsm lp-row-action">
                      Explain <IconArrowUpRight />
                    </span>
                  </button>
                </React.Fragment>
              ))}
            </div>
          </RevealSection>
        )}

        {/* Band 6: Founding Team & Core Team transition */}
          </div>
        </div>

        <div className="lp-band lp-band-obsidian">
          <div className="lp-band-inner">
            <TeamSection />
          </div>
        </div>

        {/* Band 7: FAQ & Final CTA */}
        <div className="lp-band lp-band-charcoal">
          <div className="lp-band-inner">
            <RevealSection id="faq" className="lp-section">
          <div className="lp-sec-header">
            <h2 className="heading-3">Frequently asked questions</h2>
          </div>
          <div className="lp-faq">
            {FAQ_ITEMS.map((item, i) => {
              const isOpen = openFaq === i
              return (
                <div className="lp-faq-item" key={item.q}>
                  <button
                    type="button"
                    className="lp-faq-q"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : i)}
                  >
                    <span className="title-2">{item.q}</span>
                    <IconPlus open={isOpen} />
                  </button>
                  {isOpen && <p className="body-3 lp-faq-a">{item.a}</p>}
                </div>
              )
            })}
          </div>
        </RevealSection>

        {/* A2 Final CTA identical intent to Hero */}
        <div style={{ paddingBottom: 64 }}>
          <RevealSection className="lp-final-cta">
          <h2 className="heading-2 lp-hero-title">
            Understand your next paper
            <br />
            in minutes instead of hours
          </h2>
          <p className="body-3 lp-muted" style={{ maxWidth: 520, margin: '0 auto' }}>
            Open any curated explainer right away, or paste an arXiv link to generate interactive
            diagrams with no sign up required.
          </p>
          <div className="lp-final-actions">
            <button
              type="button"
              className="lp-btn-primary button-md"
              onClick={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' })
                setTimeout(() => heroInputRef.current?.focus(), 420)
              }}
            >
              Paste an arXiv link <IconArrowRight />
            </button>
            <button
              type="button"
              className="lp-btn-secondary button-md"
              onClick={() => onOpenApp('Discover')}
            >
              Open workspace
            </button>
          </div>
        </RevealSection>
        </div>
          </div>
        </div>
      </main>

      {/* B10 Footer with legal links */}
      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <span className="title-4 lp-white">Paperloop</span>
          <div className="lp-footer-links caption-2">
            <button type="button" onClick={() => onOpenApp('Discover')}>Discover</button>
            <button type="button" onClick={() => onOpenApp('Scroll')}>Scroll</button>
            <button type="button" onClick={() => onOpenApp('Research AI')}>Research AI</button>
            <button type="button" onClick={() => onOpenApp('Paper2Build')}>Paper2Build</button>
            <a href="#faq" onClick={(e) => scrollToSection(e, 'faq')}>Privacy</a>
            <a href="#faq" onClick={(e) => scrollToSection(e, 'faq')}>Terms</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

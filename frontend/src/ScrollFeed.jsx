import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  Bookmark,
  Sparkles,
  Blocks,
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Share2,
  Check,
  Plus,
  Play,
  TrendingUp,
} from 'lucide-react'
import { art, url, standalone, request, PUBLIC_APP_URL } from './data'
import DiagramStage from './diagrams/DiagramStage'

const initials = (s = '') =>
  s
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'PL'

// Instagram-Reels-for-web vertical snap-scroll feed:
// - Full-viewport single-card snap scrolling (one paper reel at a time)
// - Story progress bars + carousel ‹ / › arrows inside each card
// - Floating action rail on the outside right edge (docks inside on mobile)
// - Up / Down reel stepper buttons + keyboard shortcuts (↑/↓, j/k, ←/→)

export default function ScrollFeed({
  list,
  saved,
  onSave,
  onAsk,
  onBuild,
  onOpen,
  onNotify,
  onImportArxiv,
}) {
  const [slideMap, setSlideMap] = useState({})
  const [expandedMap, setExpandedMap] = useState({})
  const [copiedId, setCopiedId] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const [trending, setTrending] = useState([])

  const feedRef = useRef(null)
  const rowRefs = useRef([])
  const totalCards = list.length + (trending.length > 0 ? 1 : 0)

  useEffect(() => {
    if (standalone) return
    request('trending')
      .then((d) => setTrending(d.items || []))
      .catch(() => {})
  }, [])

  // Track which reel card is centered in the snap container
  useEffect(() => {
    const root = feedRef.current
    if (!root || !totalCards) return
    const obs = new IntersectionObserver(
      (entries) => {
        let best = null
        for (const e of entries) {
          if (e.isIntersecting && (!best || e.intersectionRatio > best.intersectionRatio)) {
            best = e
          }
        }
        if (best) {
          const idx = Number(best.target.dataset.reelIdx)
          if (Number.isFinite(idx)) setActiveIdx(idx)
        }
      },
      { root, threshold: [0.35, 0.55, 0.75] },
    )
    rowRefs.current.slice(0, totalCards).forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [totalCards])

  const getSlide = (id) => slideMap[id] || 0
  const setSlide = (id, idx) => setSlideMap((m) => ({ ...m, [id]: idx }))
  const stepSlide = useCallback((p, delta) => {
    const count = Math.max(1, p.slides?.length || 1)
    setSlideMap((m) => ({ ...m, [p.id]: ((m[p.id] || 0) + delta + count) % count }))
  }, [])

  const scrollToReel = useCallback(
    (idx) => {
      const clamped = Math.max(0, Math.min(totalCards - 1, idx))
      rowRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setActiveIdx(clamped)
    },
    [totalCards],
  )

  // Keyboard navigation matching Instagram Reels web
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input,textarea,select,[contenteditable]')) return
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault()
        scrollToReel(activeIdx + 1)
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault()
        scrollToReel(activeIdx - 1)
      } else if (e.key === 'ArrowRight' && list[activeIdx]) {
        e.preventDefault()
        stepSlide(list[activeIdx], 1)
      } else if (e.key === 'ArrowLeft' && list[activeIdx]) {
        e.preventDefault()
        stepSlide(list[activeIdx], -1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeIdx, list, scrollToReel, stepSlide])

  const handleShare = async (p) => {
    const shareUrl = p.private
      ? `${PUBLIC_APP_URL}/#paper=${encodeURIComponent(p.id)}&tab=Discover`
      : `${PUBLIC_APP_URL}/p/${p.id}`
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopiedId(p.id)
      onNotify?.('Share link copied to clipboard')
      setTimeout(() => setCopiedId((v) => (v === p.id ? '' : v)), 2000)
    } catch {
      onNotify?.(shareUrl)
    }
  }

  return (
    <div className="sx-viewport">
      <div
        className="sx-feed"
        ref={feedRef}
        role="feed"
        aria-label="Instagram-style research scroll feed"
      >
        {list.map((p, idx) => {
          const slideCount = p.slides?.length || 0
          const sIdx = getSlide(p.id)
          const slide = p.slides?.[sIdx]
          const isSaved = saved.includes(p.id)
          const isExpanded = !!expandedMap[p.id]
          const isCopied = copiedId === p.id

          return (
            <div
              className="sx-reel-row"
              key={p.id}
              data-reel-idx={idx}
              ref={(el) => {
                rowRefs.current[idx] = el
              }}
            >
              <article className="sx-reel-card">
                {/* Story-style progress bars across the top */}
                {slideCount > 1 && (
                  <div className="sx-story-bars" role="tablist" aria-label="Slides">
                    {p.slides.map((s, i) => (
                      <button
                        key={i}
                        type="button"
                        role="tab"
                        aria-selected={i === sIdx}
                        aria-label={`Slide ${i + 1}: ${s.heading}`}
                        className={i === sIdx ? 'active' : i < sIdx ? 'done' : ''}
                        onClick={() => setSlide(p.id, i)}
                      />
                    ))}
                  </div>
                )}

                {/* Compact Instagram-style post header */}
                <div className="sx-header">
                  <div className="sx-avatar-ring" aria-hidden="true">
                    <span className="sx-avatar">{initials(p.short || p.title)}</span>
                  </div>
                  <div className="sx-header-meta">
                    <div className="sx-header-line">
                      <strong>{p.short || p.title}</strong>
                      <span className="sx-dot">·</span>
                      <span className="sx-venue">
                        {p.private ? 'Your PDF' : `${p.venue} ${p.year}`}
                      </span>
                    </div>
                    <div className="sx-header-sub">
                      {p.private ? 'Uploaded explainer' : p.topics[0]} · Reel {idx + 1} of{' '}
                      {totalCards}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="sx-open-btn"
                    onClick={() => onOpen?.(p)}
                    title="Open full narrated player"
                  >
                    <Play size={12} fill="currentColor" />
                    <span>Player</span>
                  </button>
                </div>

                {/* Carousel media stage */}
                <div className="sx-media">
                  <img alt="" className="sx-media-bg" src={art(p.id)} />
                  <div className="sx-media-scrim" />
                  <div className="sx-player">
                    {slide && (
                      <DiagramStage
                        paper={p}
                        slideIndex={sIdx}
                        slide={slide}
                        progress={0.48}
                        cc={false}
                      />
                    )}
                  </div>
                  {slideCount > 1 && (
                    <>
                      <button
                        type="button"
                        className="sx-carousel-btn left"
                        onClick={() => stepSlide(p, -1)}
                        aria-label="Previous slide"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        className="sx-carousel-btn right"
                        onClick={() => stepSlide(p, 1)}
                        aria-label="Next slide"
                      >
                        <ChevronRight size={18} />
                      </button>
                    </>
                  )}
                </div>

                {/* Slide indicator row + caption footer */}
                <div className="sx-footer">
                  {slideCount > 1 && (
                    <div className="sx-slide-strip">
                      <span className="sx-slide-label">
                        <b>
                          {sIdx + 1}/{slideCount}
                        </b>{' '}
                        {slide?.heading}
                      </span>
                      <div className="sx-dots" aria-hidden="true">
                        {p.slides.map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            tabIndex={-1}
                            className={i === sIdx ? 'active' : ''}
                            onClick={() => setSlide(p.id, i)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="sx-caption">
                    <h2>{p.title}</h2>
                    <div className="sx-authors">{p.by}</div>
                    <p className={isExpanded ? 'expanded' : ''}>
                      {p.hook}
                      {!isExpanded && p.hook?.length > 105 ? '' : ''}
                    </p>
                    {p.hook?.length > 90 && (
                      <button
                        type="button"
                        className="sx-more-btn"
                        onClick={() => setExpandedMap((m) => ({ ...m, [p.id]: !isExpanded }))}
                      >
                        {isExpanded ? 'less' : 'more'}
                      </button>
                    )}
                  </div>

                  {/* Mobile-only inline action bar (hidden on desktop where side rail floats) */}
                  <div className="sx-mobile-actions">
                    <button
                      type="button"
                      className={isSaved ? 'active' : ''}
                      onClick={() => onSave(p)}
                    >
                      <Bookmark size={18} fill={isSaved ? 'currentColor' : 'none'} />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                    <button type="button" onClick={() => onAsk(p)}>
                      <Sparkles size={18} />
                      <span>Ask AI</span>
                    </button>
                    <button type="button" onClick={() => onBuild(p)}>
                      <Blocks size={18} />
                      <span>Build</span>
                    </button>
                    <button
                      type="button"
                      className={isCopied ? 'active' : ''}
                      onClick={() => handleShare(p)}
                    >
                      {isCopied ? <Check size={18} /> : <Share2 size={18} />}
                      <span>{isCopied ? 'Copied' : 'Share'}</span>
                    </button>
                    <a href={url(p)} target="_blank" rel="noreferrer" className="sx-mobile-read">
                      <FileText size={16} />
                      <span>PDF</span>
                    </a>
                  </div>
                </div>
              </article>

              {/* Desktop Instagram Reels Web vertical action rail outside right edge */}
              <aside className="sx-rail" aria-label={`Actions for ${p.short || p.title}`}>
                <button
                  type="button"
                  className={isSaved ? 'active' : ''}
                  onClick={() => onSave(p)}
                  title={isSaved ? 'Remove bookmark' : 'Save paper'}
                >
                  <span>
                    <Bookmark size={20} fill={isSaved ? 'currentColor' : 'none'} />
                  </span>
                  <small>{isSaved ? 'Saved' : 'Save'}</small>
                </button>
                <button type="button" onClick={() => onAsk(p)} title="Ask Research AI">
                  <span>
                    <Sparkles size={20} />
                  </span>
                  <small>Ask AI</small>
                </button>
                <button type="button" onClick={() => onBuild(p)} title="Build a project">
                  <span>
                    <Blocks size={20} />
                  </span>
                  <small>Build</small>
                </button>
                <button
                  type="button"
                  className={isCopied ? 'active' : ''}
                  onClick={() => handleShare(p)}
                  title="Copy share link"
                >
                  <span>{isCopied ? <Check size={20} /> : <Share2 size={20} />}</span>
                  <small>{isCopied ? 'Copied' : 'Share'}</small>
                </button>
                <a href={url(p)} target="_blank" rel="noreferrer" title="Read original PDF">
                  <span className="sx-read">
                    <FileText size={20} />
                  </span>
                  <small>Read</small>
                </a>
              </aside>
            </div>
          )
        })}

        {trending.length > 0 && (
          <div
            className="sx-reel-row"
            data-reel-idx={list.length}
            ref={(el) => {
              rowRefs.current[list.length] = el
            }}
          >
            <article className="sx-reel-card sx-trending-card">
              <div className="sx-header">
                <div className="sx-avatar-ring" aria-hidden="true">
                  <span className="sx-avatar">
                    <TrendingUp size={16} />
                  </span>
                </div>
                <div className="sx-header-meta">
                  <div className="sx-header-line">
                    <strong>Trending on arXiv</strong>
                  </div>
                  <div className="sx-header-sub">Live daily CS feed · Import in one click</div>
                </div>
              </div>
              <div className="sx-trending-list">
                {trending.slice(0, 6).map((t) => (
                  <div key={t.arxiv} className="sx-trending-item">
                    <b>{t.title}</b>
                    <small>
                      {t.by} · {t.category} · {t.date}
                    </small>
                    <div className="row wrap" style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="action primary"
                        style={{ height: 30, padding: '0 12px', fontSize: 12 }}
                        onClick={() => onImportArxiv?.(t.arxiv)}
                      >
                        <Plus size={14} /> Explain this
                      </button>
                      <a
                        className="cite"
                        href={`https://arxiv.org/abs/${t.arxiv}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        arXiv:{t.arxiv}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>
        )}
      </div>

      {/* Desktop far-right Instagram Reels Web up/down navigation buttons */}
      {totalCards > 1 && (
        <div className="sx-reel-nav" aria-label="Scroll reels">
          <button
            type="button"
            onClick={() => scrollToReel(activeIdx - 1)}
            disabled={activeIdx <= 0}
            aria-label="Previous reel"
            title="Previous reel (↑)"
          >
            <ChevronUp size={20} />
          </button>
          <span className="sx-reel-count">
            {String(Math.min(activeIdx + 1, totalCards)).padStart(2, '0')}
            <small>/{String(totalCards).padStart(2, '0')}</small>
          </span>
          <button
            type="button"
            onClick={() => scrollToReel(activeIdx + 1)}
            disabled={activeIdx >= totalCards - 1}
            aria-label="Next reel"
            title="Next reel (↓)"
          >
            <ChevronDown size={20} />
          </button>
        </div>
      )}
    </div>
  )
}

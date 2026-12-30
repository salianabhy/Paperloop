import React, { useState, useEffect } from 'react'
import { Bookmark, Sparkles, Blocks, FileText, ChevronLeft, ChevronRight, ArrowUp, Plus } from 'lucide-react'
import { art, url, standalone, request } from './data'
import DiagramStage from './diagrams/DiagramStage'

// Vertical snap-scroll feed inspired directly by alphaXiv Scroll:
// floating crisp interactive diagram card on top, metadata below, action rail on the right.

export default function ScrollFeed({ list, saved, onSave, onAsk, onBuild, onImportArxiv }) {
  const [slideMap, setSlideMap] = useState({})
  const [trending, setTrending] = useState([])
  useEffect(() => {
    if (standalone) return
    request('trending')
      .then((d) => setTrending(d.items || []))
      .catch(() => {})
  }, [])
  const getSlide = (id) => slideMap[id] || 0
  const stepSlide = (p, delta) => {
    const count = Math.max(1, p.slides?.length || 1)
    setSlideMap((m) => ({ ...m, [p.id]: ((m[p.id] || 0) + delta + count) % count }))
  }

  return (
    <div className="sx-feed" role="feed" aria-label="Scroll research feed">
      {list.map((p, idx) => {
        const sIdx = getSlide(p.id)
        const slide = p.slides?.[sIdx]
        const isSaved = saved.includes(p.id)
        return (
          <article className="sx-card" key={p.id}>
            <img alt="" className="sx-bg" src={art(p.id)} />
            <div className="sx-scrim" />

            <div className="sx-top">
              <span className="sx-brand">Paperloop <b>Scroll</b></span>
              <span className="sx-pill">
                {p.private ? 'Uploaded PDF' : p.topics[0]} · #{idx + 1}
              </span>
            </div>

            <div className="sx-stage-wrap">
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
              {p.slides?.length > 1 && (
                <div className="sx-slide-nav">
                  <button type="button" onClick={() => stepSlide(p, -1)} aria-label="Previous slide">
                    <ChevronLeft size={16} />
                  </button>
                  <span>
                    {sIdx + 1} / {p.slides.length} · {slide?.heading}
                  </span>
                  <button type="button" onClick={() => stepSlide(p, 1)} aria-label="Next slide">
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>

            <div className="sx-bottom">
              <div className="sx-meta">
                <div className="sx-badges">
                  {p.private ? (
                    <span className="sx-tag accent">Your PDF</span>
                  ) : (
                    <span className="sx-tag accent">{p.venue} {p.year}</span>
                  )}
                  <span className="sx-tag">{p.slides?.length || 0} diagrams</span>
                </div>
                <h2>{p.title}</h2>
                <div className="sx-authors">{p.by}</div>
                <p>{p.hook}</p>
              </div>

              <aside className="sx-rail">
                <button
                  type="button"
                  className={isSaved ? 'active' : ''}
                  onClick={() => onSave(p)}
                  title={isSaved ? 'Remove bookmark' : 'Save paper'}
                >
                  <span><Bookmark size={18} fill={isSaved ? 'currentColor' : 'none'} /></span>
                  <small>{isSaved ? 'Saved' : 'Save'}</small>
                </button>
                <button type="button" onClick={() => onAsk(p)} title="Ask Research AI">
                  <span><Sparkles size={18} /></span>
                  <small>Ask AI</small>
                </button>
                <button type="button" onClick={() => onBuild(p)} title="Build a project">
                  <span><Blocks size={18} /></span>
                  <small>Build</small>
                </button>
                <a href={url(p)} target="_blank" rel="noreferrer" title="Read original PDF">
                  <span className="sx-read"><FileText size={18} /></span>
                  <small>Read</small>
                </a>
              </aside>
            </div>
          </article>
        )
      })}
      {trending.length > 0 && (
        <section className="panel" style={{ borderRadius: 20 }}>
          <div className="row between" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Trending on arXiv</h3>
            <span className="eyebrow">Live feed</span>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            {trending.slice(0, 5).map((t) => (
              <div key={t.arxiv} style={{ display: 'grid', gap: 4, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                <b style={{ fontSize: 13.5, lineHeight: 1.35 }}>{t.title}</b>
                <small>{t.by} · {t.category} · {t.date}</small>
                <div className="row wrap" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="action primary"
                    style={{ height: 32, padding: '0 12px', fontSize: 12 }}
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
        </section>
      )}
      <div className="sx-end">
        <ArrowUp size={18} />
        <span>You reached the end of the scroll feed</span>
      </div>
    </div>
  )
}

import React, { useState, useEffect } from 'react'
import { ZoomIn, ZoomOut, RotateCcw, ArrowUpRight, Play, Pause, Layers } from 'lucide-react'
import { url } from '../data'

export default function FigureExplorer({ paper, knowledge, initialFigureId, onJumpChapter, onExploreCode }) {
  const figures = knowledge?.figures || []
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [mode, setMode] = useState('reconstruct') // original | reconstruct | step | interactive
  const [zoom, setZoom] = useState(1)
  const [stepIdx, setStepIdx] = useState(0)
  const [stepping, setStepping] = useState(false)
  const [activeCompIdx, setActiveCompIdx] = useState(0)

  useEffect(() => {
    if (!initialFigureId) return
    const idx = figures.findIndex((f) => f.id === initialFigureId)
    if (idx >= 0) setSelectedIdx(idx)
  }, [initialFigureId, figures])

  const fig = figures[selectedIdx]
  const comps = fig?.components || []

  useEffect(() => {
    if (!stepping || !comps.length) return
    const id = setInterval(() => {
      setStepIdx((s) => (s + 1) % comps.length)
    }, 1700)
    return () => clearInterval(id)
  }, [stepping, comps.length])

  if (!figures.length) {
    return (
      <div className="lx-empty-panel">
        <Layers size={28} />
        <h3>No captioned figures detected automatically</h3>
        <p>
          This document did not expose standard captioned figure regions to text/layout extraction.
          Inspect the original document directly to review any embedded visuals.
        </p>
        <a className="action primary" href={url(paper)} target="_blank" rel="noreferrer">
          Open Original PDF <ArrowUpRight size={15} />
        </a>
      </div>
    )
  }

  const origSrc = fig.src || (fig.id && paper?.private ? `/api/figure/${paper.id}/${fig.id}` : '')
  const curIdx = mode === 'step' ? stepIdx : activeCompIdx
  const activeComp = comps[curIdx] || comps[0]

  return (
    <div className="fe-shell">
      {/* Figure selector rail */}
      <div className="fe-list">
        {figures.map((f, i) => (
          <button
            key={f.id || i}
            type="button"
            className={`fe-pill ${i === selectedIdx ? 'on' : ''}`}
            onClick={() => {
              setSelectedIdx(i)
              setActiveCompIdx(0)
              setStepIdx(0)
              setZoom(1)
            }}
          >
            <strong>Fig. {f.number}</strong>
            <span>p. {f.page}</span>
          </button>
        ))}
      </div>

      {/* Mode switcher */}
      <div className="fe-head">
        <div>
          <span className="eyebrow">Figure {fig.number} · Page {fig.page}</span>
          <h2>{fig.title}</h2>
          <p>{fig.caption}</p>
        </div>
        <div className="fe-modes" role="tablist" aria-label="Figure viewing mode">
          {onExploreCode && (
            <button type="button" onClick={() => onExploreCode({ kind: 'architecture', itemId: 'default' })}>
              Explore Implementation
            </button>
          )}
          {[
            ['original', 'A. Original Figure'],
            ['reconstruct', 'B. Animated Reconstruction'],
            ['step', 'C. Step-by-Step'],
            ['interactive', 'D. Interactive Explore'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              className={mode === k ? 'on' : ''}
              onClick={() => {
                setMode(k)
                setStepping(k === 'step')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Figure Canvas */}
      <div className="fe-stage">
        {mode === 'original' ? (
          <div className="fe-orig-wrap">
            <div className="fe-orig-tools">
              <button type="button" className="action" onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.25).toFixed(2)))}>
                <ZoomIn size={15} /> Zoom in
              </button>
              <button type="button" className="action" onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}>
                <ZoomOut size={15} /> Zoom out
              </button>
              <button type="button" className="action" onClick={() => setZoom(1)}>
                <RotateCcw size={15} /> Reset ({Math.round(zoom * 100)}%)
              </button>
              <a className="action primary" href={url(paper, fig.page)} target="_blank" rel="noreferrer">
                Open PDF p. {fig.page} <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="fe-orig-viewport">
              {origSrc ? (
                <img
                  src={origSrc}
                  alt={fig.caption}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center', transition: 'transform 0.2s ease' }}
                />
              ) : (
                <div className="fe-no-img">
                  <p>Catalog paper preview — open the PDF directly on page {fig.page} to view the original figure crop.</p>
                  <a className="action primary" href={url(paper, fig.page)} target="_blank" rel="noreferrer">
                    View Figure on Page {fig.page} <ArrowUpRight size={15} />
                  </a>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="fe-anim-wrap">
            <svg viewBox="0 0 820 260" className="lx-svg">
              <defs>
                <marker id="fe-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,0 L8,4 L0,8 Z" fill="#ff7a33" />
                </marker>
              </defs>
              {comps.map((c, i) => {
                const count = Math.max(1, comps.length)
                const gap = count > 1 ? 640 / (count - 1) : 0
                const x = count === 1 ? 410 : 90 + i * gap
                const y = i % 2 === 0 ? 105 : 155
                const nextX = count === 1 ? 410 : 90 + (i + 1) * gap
                const nextY = (i + 1) % 2 === 0 ? 105 : 155
                const isSel = i === curIdx
                const dimmed = mode === 'step' && !isSel
                return (
                  <g key={c.id || i} opacity={dimmed ? 0.36 : 1} style={{ transition: 'opacity 0.25s' }}>
                    {i < count - 1 && (
                      <line
                        x1={x + 62}
                        y1={y}
                        x2={nextX - 66}
                        y2={nextY}
                        stroke={isSel ? '#ff7a33' : '#475569'}
                        strokeWidth={isSel ? 2.8 : 1.8}
                        markerEnd="url(#fe-arr)"
                      />
                    )}
                    <g
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        setActiveCompIdx(i)
                        setStepIdx(i)
                        setStepping(false)
                      }}
                    >
                      <rect
                        x={x - 62}
                        y={y - 34}
                        width="124"
                        height="68"
                        rx="12"
                        fill={isSel ? '#1e293b' : '#0f172a'}
                        stroke={isSel ? '#ff7a33' : '#334155'}
                        strokeWidth={isSel ? 2.8 : 1.5}
                      />
                      <text x={x} y={y - 4} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">
                        {c.name.slice(0, 14)}
                      </text>
                      <text x={x} y={y + 15} textAnchor="middle" fill={isSel ? '#ff9f66' : '#94a3b8'} fontSize="10">
                        {c.role.slice(0, 16)}
                      </text>
                    </g>
                  </g>
                )
              })}
            </svg>

            {mode === 'step' && (
              <div className="fe-step-bar">
                <button type="button" className="action primary" onClick={() => setStepping((s) => !s)}>
                  {stepping ? <Pause size={15} /> : <Play size={15} />}
                  {stepping ? 'Pause walkthrough' : 'Auto-step'}
                </button>
                <span className="lx-mono">
                  Stage {curIdx + 1} / {comps.length}
                </span>
              </div>
            )}

            {activeComp && (
              <div className="fe-comp-panel">
                <div className="row between wrap">
                  <div>
                    <span className="eyebrow">{activeComp.role}</span>
                    <h3>{activeComp.name}</h3>
                  </div>
                  <div className="row wrap">
                    {onExploreCode && (
                      <button
                        type="button"
                        className="action primary"
                        onClick={() => onExploreCode({ kind: 'architecture', itemId: `comp-${curIdx + 1}` })}
                      >
                        View Component Code
                      </button>
                    )}
                    {fig.chapterId && onJumpChapter && (
                      <button type="button" className="action" onClick={() => onJumpChapter(fig.chapterId)}>
                        Jump to lecture chapter
                      </button>
                    )}
                  </div>
                </div>
                <div className="fe-comp-grid">
                  <div><strong>What is this?</strong><p>{activeComp.what}</p></div>
                  <div><strong>Why required?</strong><p>{activeComp.why}</p></div>
                  <div><strong>Input → Output</strong><p>{activeComp.input} → {activeComp.output}</p></div>
                  <div><strong>Math / Next</strong><p>{activeComp.math} · Next: {activeComp.next}</p></div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {fig.subfigures?.length > 0 && (
        <div className="fe-subfigs">
          <span className="eyebrow">Subfigures detected</span>
          <div className="row wrap">
            {fig.subfigures.map((sf, i) => (
              <div key={i} className="fe-sub-chip">
                <strong>{sf.label}</strong> {sf.description}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

import React, { useState } from 'react'
import { ArrowUpRight, ZoomIn, ZoomOut } from 'lucide-react'
import { url } from '../data'

// Generic interactive diagram renderers driven by a structured `scene` spec.
// Works identically for:
//   1. Automatically analyzed uploaded PDFs (offline & server-side)
//   2. AI-generated grounded storyboards (when a live LLM endpoint is connected)

function PageChip({ paper, page }) {
  if (!paper || !page) return null
  return (
    <a
      className="dx-excerpt-chip"
      href={url(paper, page)}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      p. {page} <ArrowUpRight size={11} />
    </a>
  )
}

function TimelineDynamic({ scene, progress, paper }) {
  const [picked, setPicked] = useState(0)
  const lanes = scene.lanes || []
  const scanX = 135 + ((progress * 1.1) % 1) * 535
  const activeLane = lanes[picked] || lanes[0]

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">{scene.title || 'Pipeline Timeline'}</div>
          <div className="dx-sub">{scene.subtitle || 'How the paper moves from input to output'}</div>
        </div>
        <span className="dx-badge dx-accent">timeline</span>
      </div>
      <div className="dx-body">
        <svg viewBox="0 0 700 205" className="dx-svg">
          {lanes.slice(0, 3).map((lane, row) => {
            const y = 44 + row * 56
            const startX = 140 + (lane.start ?? row * 0.24) * 480
            const width = Math.max(96, (lane.span ?? 0.36) * 480)
            const hot = scanX >= startX && scanX <= startX + width
            const sel = picked === row
            const fillColors = ['#dbeafe', '#ede9fe', '#dcfce7']
            const strokeColors = ['#2563eb', '#7c3aed', '#16a34a']
            return (
              <g key={row} onClick={() => setPicked(row)} style={{ cursor: 'pointer' }}>
                <line x1="125" y1={y + 18} x2="670" y2={y + 18} stroke="#e2e8f0" strokeWidth="1.5" />
                <text x="14" y={y + 22} fontSize="11" fontWeight="700" fill={sel ? '#0f172a' : '#475569'}>
                  {(lane.label || `Stage ${row + 1}`).slice(0, 14)}
                </text>
                <rect
                  x={startX}
                  y={y}
                  width={Math.min(width, 670 - startX)}
                  height="36"
                  rx="8"
                  fill={fillColors[row % 3]}
                  stroke={hot || sel ? strokeColors[row % 3] : '#cbd5e1'}
                  strokeWidth={hot || sel ? 2.2 : 1.2}
                />
                <text
                  x={startX + Math.min(width, 670 - startX) / 2}
                  y={y + 22}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {(lane.bar || lane.label || '').slice(0, 26)}
                </text>
              </g>
            )
          })}
          <line x1={scanX} y1="18" x2={scanX} y2="195" stroke="#0f172a" strokeWidth="2" />
          <circle cx={scanX} cy="18" r="4" fill="#0f172a" />
        </svg>
      </div>
      <div className="dx-foot">
        <span className="dx-detail-pill">
          {activeLane?.detail || 'Click a stage lane to inspect its extracted source context'}
        </span>
        <PageChip paper={paper} page={activeLane?.page || scene.page} />
      </div>
    </div>
  )
}

function SchematicDynamic({ scene, progress, paper }) {
  const [selected, setSelected] = useState(null)
  const nodes = (scene.nodes || []).slice(0, 5)
  const autoIdx = Math.min(nodes.length - 1, Math.floor(progress * Math.max(1, nodes.length)))
  const activeIdx = selected ?? autoIdx
  const active = nodes[activeIdx]
  const count = Math.max(1, nodes.length)
  const gap = count > 1 ? 560 / (count - 1) : 0

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">{scene.title || 'System Architecture'}</div>
          <div className="dx-sub">{scene.subtitle || 'Key concepts extracted directly from the paper'}</div>
        </div>
        <span className="dx-badge">schematic</span>
      </div>
      <div className="dx-body">
        <svg viewBox="0 0 700 190" className="dx-svg">
          <defs>
            <marker id="dyn-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#0f172a" />
            </marker>
          </defs>
          {nodes.map((node, i) => {
            const x = count === 1 ? 350 : 70 + i * gap
            const y = i % 2 === 0 ? 74 : 112
            const nextX = count === 1 ? 350 : 70 + (i + 1) * gap
            const nextY = (i + 1) % 2 === 0 ? 74 : 112
            const isSel = i === activeIdx
            return (
              <g key={i}>
                {i < nodes.length - 1 && (
                  <line
                    x1={x + 54}
                    y1={y}
                    x2={nextX - 58}
                    y2={nextY}
                    stroke={i < activeIdx ? '#2563eb' : '#94a3b8'}
                    strokeWidth={i === activeIdx - 1 ? 2.4 : 1.8}
                    strokeDasharray={i === activeIdx ? '5 4' : 'none'}
                    className={i === activeIdx ? 'dx-playhead-pulse' : ''}
                    markerEnd="url(#dyn-arr)"
                  />
                )}
                <g className="dx-node-btn" onClick={() => setSelected(i)}>
                  <rect
                    x={x - 54}
                    y={y - 28}
                    width="108"
                    height="56"
                    rx="11"
                    fill={isSel ? '#0f172a' : '#ffffff'}
                    stroke={isSel ? '#2563eb' : '#cbd5e1'}
                    strokeWidth={isSel ? 2.4 : 1.5}
                  />
                  <text
                    x={x}
                    y={y - 2}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill={isSel ? '#c0f878' : '#0f172a'}
                  >
                    {(node.label || '').slice(0, 14)}
                  </text>
                  <text
                    x={x}
                    y={y + 14}
                    textAnchor="middle"
                    fontSize="8.5"
                    fill={isSel ? '#cbd5e1' : '#64748b'}
                  >
                    {(node.role || `step ${i + 1}`).slice(0, 16)}
                  </text>
                </g>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="dx-foot">
        <span className="dx-detail-pill">
          {active?.detail || 'Click any node to read the matching paper sentence'}
        </span>
        <PageChip paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

function MatrixDynamic({ scene, progress, paper }) {
  const [selected, setSelected] = useState(0)
  const rows = (scene.rows || []).slice(0, 4)
  const active = rows[selected] || rows[0]

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">{scene.title || 'Extracted Findings & Metrics'}</div>
          <div className="dx-sub">{scene.subtitle || 'Structured breakdown grounded in PDF excerpts'}</div>
        </div>
        <span className="dx-badge dx-lime">breakdown</span>
      </div>
      <div className="dx-body">
        <div className="dx-matrix">
          <div className="dx-matrix-row dx-matrix-head">
            <span>{scene.columns?.[0] || 'Claim / Component'}</span>
            <span style={{ textAlign: 'center' }}>{scene.columns?.[1] || 'Value'}</span>
            <span style={{ textAlign: 'center' }}>{scene.columns?.[2] || 'Type'}</span>
            <span style={{ textAlign: 'right' }}>{scene.columns?.[3] || 'Page'}</span>
          </div>
          {rows.map((r, i) => (
            <div
              key={i}
              className={`dx-matrix-row ${r.tone || 'neutral'} ${selected === i || Math.floor(progress * rows.length) === i ? 'selected' : ''}`}
              onClick={() => setSelected(i)}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.label}
              </span>
              <span style={{ textAlign: 'center' }}>
                <span className="dx-pill-val dx-mono">{r.value}</span>
              </span>
              <span style={{ textAlign: 'center', opacity: 0.8 }}>{r.tag || 'metric'}</span>
              <span className="dx-mono" style={{ textAlign: 'right', color: '#c0f878' }}>
                p. {r.page || scene.page || 1}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="dx-foot">
        <span className="dx-detail-pill">{active?.detail || 'Click a row to inspect full excerpt'}</span>
        <PageChip paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

function BarsDynamic({ scene, progress, paper }) {
  const [selected, setSelected] = useState(0)
  const items = (scene.bars || []).slice(0, 5)
  const maxVal = Math.max(1, ...items.map((b) => Math.abs(Number(b.numeric) || 1)))
  const active = items[selected] || items[0]

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">{scene.title || 'Quantitative Numbers from Paper'}</div>
          <div className="dx-sub">{scene.subtitle || 'Automatically extracted numeric mentions — verify in PDF'}</div>
        </div>
        <span className="dx-badge dx-lime">metrics</span>
      </div>
      <div className="dx-body" style={{ display: 'grid', gap: 9 }}>
        {items.map((b, i) => {
          const pct = Math.max(8, (Math.abs(Number(b.numeric) || 1) / maxVal) * 100 * Math.min(1, progress * 2.2 + 0.45))
          const isSel = i === selected
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSelected(i)}
              style={{ display: 'grid', gap: 3, textAlign: 'left', width: '100%', padding: 0 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(8.5px,1.25cqw,11.5px)', color: isSel ? '#fff' : '#cbd5e1' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '72%' }}>
                  {b.label}
                </span>
                <strong className="dx-mono" style={{ color: isSel ? '#c0f878' : '#7dd3fc' }}>
                  {b.display}
                </strong>
              </div>
              <div className="dx-bar-track">
                <div
                  className="dx-bar-fill"
                  style={{ width: `${pct}%`, background: isSel ? '#c0f878' : '#38bdf8' }}
                />
              </div>
            </button>
          )
        })}
      </div>
      <div className="dx-foot">
        <span className="dx-detail-pill">{active?.detail || 'Click a bar to read its source sentence'}</span>
        <PageChip paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

function CompareDynamic({ scene, paper }) {
  const [focus, setFocus] = useState('both')
  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">{scene.title || 'Problem vs. Proposed Approach'}</div>
          <div className="dx-sub">{scene.subtitle || 'Key contrast identified in this document'}</div>
        </div>
        <span className="dx-badge">contrast</span>
      </div>
      <div className="dx-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'stretch' }}>
        <div
          onClick={() => setFocus('left')}
          style={{
            background: focus === 'left' ? '#fee2e2' : '#f1f5f9',
            border: `1.5px solid ${focus === 'left' ? '#ef4444' : '#cbd5e1'}`,
            borderRadius: 10,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 'clamp(8px,1.1cqw,10px)', fontWeight: 700, textTransform: 'uppercase', color: '#dc2626' }}>
            {scene.left?.heading || 'Caveats / Challenge'}
          </span>
          <p style={{ margin: 0, fontSize: 'clamp(8.5px,1.25cqw,11.5px)', lineHeight: 1.4, color: '#1e293b' }}>
            {scene.left?.text}
          </p>
        </div>
        <div
          onClick={() => setFocus('right')}
          style={{
            background: focus === 'right' ? '#dcfce7' : '#f1f5f9',
            border: `1.5px solid ${focus === 'right' ? '#16a34a' : '#cbd5e1'}`,
            borderRadius: 10,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 'clamp(8px,1.1cqw,10px)', fontWeight: 700, textTransform: 'uppercase', color: '#15803d' }}>
            {scene.right?.heading || 'Key Contribution'}
          </span>
          <p style={{ margin: 0, fontSize: 'clamp(8.5px,1.25cqw,11.5px)', lineHeight: 1.4, color: '#1e293b' }}>
            {scene.right?.text}
          </p>
        </div>
      </div>
      <div className="dx-foot">
        <span className="dx-hint">Click either card to highlight</span>
        <PageChip paper={paper} page={focus === 'left' ? scene.left?.page : scene.right?.page || scene.page} />
      </div>
    </div>
  )
}

function FigureDynamic({ scene, paper }) {
  const [zoomed, setZoomed] = useState(false)
  const fig = paper?.figures?.[scene.figureIndex] || {
    src: scene.imageSrc,
    page: scene.page || 1,
    caption: scene.caption || scene.detail,
  }
  const src = fig.src || (fig.id && paper?.private ? `/api/figure/${paper.id}/${fig.id}` : '')

  if (!src) {
    return <SchematicDynamic scene={scene} progress={0.5} paper={paper} />
  }

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">{scene.title || `Figure from Page ${fig.page || 1}`}</div>
          <div className="dx-sub">{scene.subtitle || 'Actual image extracted from your uploaded PDF'}</div>
        </div>
        <span className="dx-badge dx-accent">PDF figure</span>
      </div>
      <div className="dx-body">
        <div className="dx-figure-layout">
          <div
            className={`dx-figure-frame ${zoomed ? 'zoomed' : ''}`}
            onClick={() => setZoomed(!zoomed)}
            title={zoomed ? 'Click to reset zoom' : 'Click to zoom figure'}
          >
            <img src={src} alt={fig.caption || 'Extracted paper figure'} />
          </div>
          <div className="dx-figure-meta">
            <span className="dx-badge" style={{ alignSelf: 'flex-start' }}>
              Page {fig.page || scene.page || 1}
            </span>
            <p>{fig.caption || scene.detail || 'Visual context extracted directly from the paper.'}</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="dx-btn" onClick={() => setZoomed(!zoomed)}>
                {zoomed ? <ZoomOut size={12} /> : <ZoomIn size={12} />}
                {zoomed ? 'Reset' : 'Zoom'}
              </button>
              <PageChip paper={paper} page={fig.page || scene.page || 1} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function DynamicScene({ scene, progress, paper }) {
  if (!scene) return null
  switch (scene.type) {
    case 'figure':
      return <FigureDynamic scene={scene} paper={paper} />
    case 'timeline':
      return <TimelineDynamic scene={scene} progress={progress} paper={paper} />
    case 'matrix':
      return <MatrixDynamic scene={scene} progress={progress} paper={paper} />
    case 'bars':
      return <BarsDynamic scene={scene} progress={progress} paper={paper} />
    case 'compare':
      return <CompareDynamic scene={scene} paper={paper} />
    case 'schematic':
    default:
      return <SchematicDynamic scene={scene} progress={progress} paper={paper} />
  }
}

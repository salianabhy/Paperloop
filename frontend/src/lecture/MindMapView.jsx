import React, { useState, useRef, useMemo } from 'react'
import {
  ZoomIn,
  ZoomOut,
  Maximize,
  Minimize,
  Search,
  Download,
  ArrowUpRight,
  Play,
  Sparkles,
  ChevronsUpDown,
} from 'lucide-react'
import { url, time } from '../data'

export default function MindMapView({ paper, knowledge, onJumpTimestamp, onAskAI }) {
  const mm = knowledge?.mindMap
  const [viewMode, setViewMode] = useState('detailed') // quick | detailed
  const [expanded, setExpanded] = useState(() => new Set(['mm-problem', 'mm-solution', 'mm-math', 'mm-results']))
  const [selected, setSelected] = useState(mm?.center || null)
  const [query, setQuery] = useState('')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [full, setFull] = useState(false)

  const dragRef = useRef(null)
  const svgRef = useRef(null)
  const wrapRef = useRef(null)

  const branches = useMemo(() => {
    const raw = mm?.branches || []
    return viewMode === 'quick' ? raw.filter((b) => b.quick !== false) : raw
  }, [mm, viewMode])

  const layout = useMemo(() => {
    if (!mm?.center) return { nodes: [], edges: [] }
    const cx = 560
    const cy = 340
    const nodes = [{ ...mm.center, x: cx, y: cy, isRoot: true }]
    const rawEdges = []

    const bCount = Math.max(1, branches.length)
    branches.forEach((b, bi) => {
      const ang = (bi / bCount) * Math.PI * 2 - Math.PI / 2
      const bx = cx + Math.cos(ang) * 265
      const by = cy + Math.sin(ang) * 225
      nodes.push({ ...b, x: bx, y: by, isBranch: true })
      rawEdges.push({ from: mm.center.id, to: b.id, color: b.color })

      const showKids = viewMode === 'detailed' && expanded.has(b.id)
      const kids = showKids ? b.children || [] : []
      kids.forEach((k, ki) => {
        const spread = (ki - (kids.length - 1) / 2) * 0.65
        const ka = ang + spread
        const kx = bx + Math.cos(ka) * 185
        const ky = by + Math.sin(ka) * 145
        nodes.push({ ...k, x: kx, y: ky, isLeaf: true, parentId: b.id })
        rawEdges.push({ from: b.id, to: k.id, color: k.color || b.color })
      })
    })

    // Iterative bounding-box repulsion pass so expanded pills never overlap
    for (let iter = 0; iter < 28; iter++) {
      for (let i = 1; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          const minW = a.isBranch || b.isBranch ? 176 : 158
          const minH = 46
          const dx = b.x - a.x
          const dy = b.y - a.y
          if (Math.abs(dx) < minW && Math.abs(dy) < minH) {
            const pushX = (minW - Math.abs(dx)) * 0.35 * (dx >= 0 ? 1 : -1)
            const pushY = (minH - Math.abs(dy)) * 0.45 * (dy >= 0 ? 1 : -1)
            a.x -= pushX
            b.x += pushX
            a.y -= pushY
            b.y += pushY
          }
        }
      }
    }

    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
    const edges = rawEdges
      .map((e) => {
        const src = byId[e.from]
        const dst = byId[e.to]
        return src && dst ? { ...e, x1: src.x, y1: src.y, x2: dst.x, y2: dst.y } : null
      })
      .filter(Boolean)

    return { nodes, edges }
  }, [mm, branches, expanded, viewMode])

  if (!mm) return null

  const toggleBranch = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const expandAll = () => setExpanded(new Set((mm.branches || []).map((b) => b.id)))
  const collapseAll = () => setExpanded(new Set())

  const qLow = query.trim().toLowerCase()
  const matchesQuery = (n) =>
    !qLow ||
    `${n.label} ${n.shortNote || ''} ${n.detailedNote || ''}`.toLowerCase().includes(qLow)

  const exportSvg = () => {
    if (!svgRef.current) return
    const xml = new XMLSerializer().serializeToString(svgRef.current)
    const blob = new Blob([xml], { type: 'image/svg+xml' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${paper.id}-mindmap.svg`
    a.click()
  }

  const exportPng = () => {
    if (!svgRef.current) return
    const xml = new XMLSerializer().serializeToString(svgRef.current)
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = 1600
      c.height = 1000
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#0e0e0f'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const a = document.createElement('a')
      a.href = c.toDataURL('image/png')
      a.download = `${paper.id}-mindmap.png`
      a.click()
    }
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)
  }

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await wrapRef.current?.requestFullscreen?.()
      setFull((f) => !f)
    } catch {
      setFull((f) => !f)
    }
  }

  return (
    <div ref={wrapRef} className={`mm-shell ${full ? 'is-full' : ''}`}>
      <div className="mm-toolbar">
        <div className="fe-modes">
          <button type="button" className={viewMode === 'quick' ? 'on' : ''} onClick={() => setViewMode('quick')}>
            Quick Revision
          </button>
          <button type="button" className={viewMode === 'detailed' ? 'on' : ''} onClick={() => setViewMode('detailed')}>
            Detailed Exploration
          </button>
        </div>

        <label className="mm-search">
          <Search size={14} />
          <input
            placeholder="Search concepts…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <div className="row wrap">
          <button type="button" className="action" onClick={expandAll}><ChevronsUpDown size={14} /> Expand all</button>
          <button type="button" className="action" onClick={collapseAll}>Collapse</button>
          <button type="button" className="action" onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}><ZoomIn size={14} /></button>
          <button type="button" className="action" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}><ZoomOut size={14} /></button>
          <button type="button" className="action" onClick={exportPng}><Download size={14} /> PNG</button>
          <button type="button" className="action" onClick={exportSvg}>SVG</button>
          <button type="button" className="action" onClick={() => window.print()}>PDF</button>
          <button type="button" className="action" onClick={toggleFull}>{full ? <Minimize size={14} /> : <Maximize size={14} />}</button>
        </div>
      </div>

      <div className="mm-body">
        <div
          className="mm-canvas-wrap"
          onPointerDown={(e) => {
            if (e.target.closest('g')) return
            dragRef.current = { sx: e.clientX - pan.x, sy: e.clientY - pan.y }
          }}
          onPointerMove={(e) => {
            if (dragRef.current) setPan({ x: e.clientX - dragRef.current.sx, y: e.clientY - dragRef.current.sy })
          }}
          onPointerUp={() => { dragRef.current = null }}
          onPointerLeave={() => { dragRef.current = null }}
        >
          <svg ref={svgRef} viewBox="0 0 960 580" className="mm-svg">
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`} style={{ transformOrigin: '480px 290px' }}>
              {layout.edges.map((ed, i) => {
                const hit = selected && (selected.id === ed.from || selected.id === ed.to)
                return (
                  <path
                    key={i}
                    d={`M ${ed.x1} ${ed.y1} Q ${(ed.x1 + ed.x2) / 2} ${ed.y1} ${ed.x2} ${ed.y2}`}
                    fill="none"
                    stroke={ed.color || '#475569'}
                    strokeWidth={hit ? 3.2 : 1.8}
                    opacity={hit ? 1 : 0.55}
                  />
                )
              })}
              {layout.nodes.map((n) => {
                const isSel = selected?.id === n.id
                const dim = qLow && !matchesQuery(n)
                const w = n.isRoot ? 190 : n.isBranch ? 168 : 138
                const h = n.isRoot ? 56 : n.isBranch ? 44 : 36
                return (
                  <g
                    key={n.id}
                    opacity={dim ? 0.22 : 1}
                    style={{ cursor: 'pointer', transition: 'opacity 0.2s' }}
                    onClick={() => {
                      setSelected(n)
                      if (n.isBranch && viewMode === 'detailed') toggleBranch(n.id)
                    }}
                  >
                    <rect
                      x={n.x - w / 2}
                      y={n.y - h / 2}
                      width={w}
                      height={h}
                      rx={n.isRoot ? 28 : 12}
                      fill={isSel ? n.color || '#ff6719' : '#111827'}
                      stroke={n.color || '#ff6719'}
                      strokeWidth={isSel ? 3 : 1.8}
                    />
                    <text
                      x={n.x}
                      y={n.y + 4}
                      textAnchor="middle"
                      fill={isSel ? '#0b0f17' : '#f8fafc'}
                      fontSize={n.isRoot ? 13.5 : n.isBranch ? 12 : 10.5}
                      fontWeight={n.isRoot || n.isBranch ? 700 : 600}
                    >
                      {(n.label || '').slice(0, 22)}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>
        </div>

        {/* Contextual Node Inspector */}
        <aside className="mm-panel">
          {selected ? (
            <>
              <span className="eyebrow" style={{ color: selected.color || '#ff6719' }}>Concept detail</span>
              <h3>{selected.label}</h3>
              <p className="mm-short">{selected.shortNote}</p>
              <p className="mm-detail">{selected.detailedNote}</p>

              {selected.metrics?.length > 0 && (
                <div className="mm-block">
                  <span className="eyebrow">Key numbers</span>
                  {selected.metrics.map((m, i) => <small key={i}>{m}</small>)}
                </div>
              )}

              <div className="mm-actions">
                {selected.chapterId && onJumpTimestamp && (
                  <button
                    type="button"
                    className="action primary"
                    onClick={() => onJumpTimestamp(selected.chapterId)}
                  >
                    <Play size={14} /> Lecture ({time(selected.timestamp || 0)})
                  </button>
                )}
                {onAskAI && (
                  <button
                    type="button"
                    className="action"
                    onClick={() => onAskAI(`Explain "${selected.label}" in ${paper.title}`)}
                  >
                    <Sparkles size={14} /> Ask Research AI
                  </button>
                )}
                <a className="action" href={url(paper, selected.page || 1)} target="_blank" rel="noreferrer">
                  PDF p. {selected.page || 1} <ArrowUpRight size={14} />
                </a>
              </div>
            </>
          ) : (
            <p>Click any node on the mind map to inspect its details, equations, and lecture timestamp.</p>
          )}
        </aside>
      </div>
    </div>
  )
}

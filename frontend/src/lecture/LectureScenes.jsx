import React, { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { url } from '../data'

// 3Blue1Brown-inspired generalized programmatic animation engine.
// Renders clean, color-coded, source-grounded mathematical & architectural animations
// driven continuously by `progress` (0..1) synced to narration — NEVER hardcoded per paper!

const clamp01 = (x) => Math.max(0, Math.min(1, x))
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3)

function SrcLink({ paper, page }) {
  if (!paper || !page) return null
  return (
    <a
      className="lx-src-link"
      href={url(paper, page)}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      p. {page} <ArrowUpRight size={12} />
    </a>
  )
}

function GridBg() {
  return (
    <svg className="lx-grid-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="lx-grid-pat" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="800" height="420" fill="url(#lx-grid-pat)" />
    </svg>
  )
}

// 1. Title Hook — cinematic constellation card
function TitleHookScene({ scene, progress, paper }) {
  const reveal = easeOut(Math.max(0.35, progress) * 2.4)
  const terms = scene.terms || []
  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-hook-inner" style={{ opacity: 1, transform: `translateY(${(1 - reveal) * 10}px)` }}>
        <span className="lx-badge-orange">Deep Lecture · 12 Chapters</span>
        <h2 className="lx-hook-title">{scene.title}</h2>
        <p className="lx-hook-sub">{scene.subtitle}</p>
        <div className="lx-hook-terms">
          {terms.slice(0, 6).map((t, i) => {
            const on = progress === 0 || progress >= i * 0.06
            return (
              <span
                key={t}
                className="lx-term-pill"
                style={{
                  opacity: on ? 1 : 0.45,
                  transform: `translateY(${on ? 0 : 6}px)`,
                }}
              >
                {t}
              </span>
            )
          })}
        </div>
        <div className="lx-hook-foot">
          <span>{scene.authors}</span>
          <SrcLink paper={paper} page={scene.page} />
        </div>
      </div>
    </div>
  )
}

// 2. Prerequisite / Summary Concept Graph with animated radial links
function ConceptGraphScene({ scene, progress, paper }) {
  const nodes = scene.nodes || []
  const [selected, setSelected] = useState(0)
  const activeIdx = Math.min(nodes.length - 1, selected)
  const active = nodes[activeIdx] || nodes[0]
  const cx = 400
  const cy = 205
  const rx = 250
  const ry = 122

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <span className="lx-tag">concept graph</span>
      </div>
      <svg viewBox="0 0 800 385" className="lx-svg">
        {nodes.map((n, i) => {
          const ang = (i / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2
          const nx = cx + Math.cos(ang) * rx
          const ny = cy + Math.sin(ang) * ry
          const show = clamp01((progress - i * 0.09) * 3.2)
          const pDot = ((progress * 1.4 + i * 0.22) % 1)
          const px = cx + (nx - cx) * pDot
          const py = cy + (ny - cy) * pDot
          const isSel = i === activeIdx
          return (
            <g key={i} opacity={Math.max(0.18, show)} style={{ cursor: 'pointer' }} onClick={() => setSelected(i)}>
              <line
                x1={cx} y1={cy} x2={nx} y2={ny}
                stroke={isSel ? '#ff7a33' : '#334155'}
                strokeWidth={isSel ? 2.6 : 1.6}
              />
              {show > 0.4 && <circle cx={px} cy={py} r="4.5" fill={isSel ? '#ff7a33' : '#60a5fa'} />}
              <rect
                x={nx - 78} y={ny - 26} width="156" height="52" rx="12"
                fill={isSel ? '#1e293b' : '#111827'}
                stroke={isSel ? '#ff7a33' : '#334155'}
                strokeWidth={isSel ? 2.4 : 1.5}
              />
              <text x={nx} y={ny - 3} textAnchor="middle" fill={isSel ? '#fff' : '#e2e8f0'} fontSize="13.5" fontWeight="700">
                {(n.label || '').slice(0, 16)}
              </text>
              <text x={nx} y={ny + 15} textAnchor="middle" fill={isSel ? '#ff9f66' : '#94a3b8'} fontSize="10.5">
                {n.role || 'concept'}
              </text>
            </g>
          )
        })}
        <circle cx={cx} cy={cy} r="58" fill="#0f172a" stroke="#ff7a33" strokeWidth="2.8" />
        <text x={cx} y={cy + 5} textAnchor="middle" fill="#fff" fontSize="14.5" fontWeight="700">
          {(scene.center || 'Paper').slice(0, 14)}
        </text>
      </svg>
      <div className="lx-detail-bar">
        <span>{active?.detail}</span>
        <SrcLink paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

// 3. Before vs. Proposed Comparison Split
function ComparisonSplitScene({ scene, progress, paper }) {
  const [focus, setFocus] = useState('both')
  const leftOp = easeOut(progress * 2.8)
  const rightOp = easeOut((progress - 0.18) * 2.8)
  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <span className="lx-tag">comparison</span>
      </div>
      <div className="lx-split">
        <div
          className={`lx-split-card bad ${focus === 'right' ? 'dim' : ''}`}
          style={{ opacity: Math.max(0.25, leftOp), transform: `translateX(${(1 - leftOp) * -18}px)` }}
          onClick={() => setFocus(focus === 'left' ? 'both' : 'left')}
        >
          <div className="lx-split-top">
            <span className="lx-pill-red">{scene.left?.badge || 'before'}</span>
            <SrcLink paper={paper} page={scene.left?.page} />
          </div>
          <h4>{scene.left?.heading}</h4>
          <p>{scene.left?.text}</p>
        </div>
        <div className="lx-split-arrow">→</div>
        <div
          className={`lx-split-card good ${focus === 'left' ? 'dim' : ''}`}
          style={{ opacity: Math.max(0.25, rightOp), transform: `translateX(${(1 - rightOp) * 18}px)` }}
          onClick={() => setFocus(focus === 'right' ? 'both' : 'right')}
        >
          <div className="lx-split-top">
            <span className="lx-pill-green">{scene.right?.badge || 'this paper'}</span>
            <SrcLink paper={paper} page={scene.right?.page} />
          </div>
          <h4>{scene.right?.heading}</h4>
          <p>{scene.right?.text}</p>
        </div>
      </div>
    </div>
  )
}

// 4. Multi-stage Animated Architecture with Moving Particles & Smooth Camera Zoom
function ArchitectureFlowScene({ scene, progress, paper }) {
  const nodes = scene.nodes || []
  const [selected, setSelected] = useState(null)
  const [zoomActive, setZoomActive] = useState(false)
  const autoIdx = Math.min(nodes.length - 1, Math.floor(progress * Math.max(1, nodes.length)))
  const activeIdx = selected ?? autoIdx
  const active = nodes[activeIdx] || nodes[0]
  const count = Math.max(1, nodes.length)
  const gap = count > 1 ? 620 / (count - 1) : 0
  const activeX = count === 1 ? 400 : 90 + activeIdx * gap

  // Smooth camera zoom onto active module when Zoom mode is toggled on
  const vb = zoomActive
    ? `${Math.max(0, Math.min(460, activeX - 170))} 45 340 180`
    : '0 0 800 280'

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <button
          type="button"
          className={`lx-tag ${zoomActive ? 'lx-tag-on' : ''}`}
          onClick={() => setZoomActive((z) => !z)}
        >
          {zoomActive ? 'Reset camera' : 'Zoom active block'}
        </button>
      </div>
      <svg viewBox={vb} className="lx-svg lx-cam-svg">
        {nodes.map((node, i) => {
          const x = count === 1 ? 400 : 90 + i * gap
          const y = 135
          const nextX = count === 1 ? 400 : 90 + (i + 1) * gap
          const isSel = i === activeIdx
          const col = node.color || '#60a5fa'
          const built = clamp01((progress - i * 0.1) * 3.5)
          const pulseT = ((progress * 2.4 + i * 0.15) % 1)
          const px = x + 64 + (nextX - 64 - (x + 64)) * pulseT
          return (
            <g key={i} opacity={Math.max(0.22, built)}>
              {i < count - 1 && (
                <>
                  <line
                    x1={x + 62} y1={y} x2={nextX - 62} y2={y}
                    stroke={i < activeIdx ? col : '#475569'}
                    strokeWidth={i === activeIdx - 1 ? 3 : 2}
                  />
                  <circle cx={px} cy={y} r="5.5" fill={col} />
                </>
              )}
              <g style={{ cursor: 'pointer' }} onClick={() => setSelected(i)}>
                {isSel && (
                  <rect x={x - 66} y={y - 54} width="132" height="108" rx="18" fill="none" stroke={col} strokeWidth="2" opacity="0.45" />
                )}
                <rect
                  x={x - 58} y={y - 46} width="116" height="92" rx="14"
                  fill={isSel ? '#1e293b' : '#0f172a'}
                  stroke={isSel ? col : '#334155'}
                  strokeWidth={isSel ? 2.8 : 1.6}
                />
                <circle cx={x} cy={y - 22} r="5" fill={col} />
                <text x={x} y={y + 4} textAnchor="middle" fill="#fff" fontSize="13.5" fontWeight="700">
                  {(node.label || '').slice(0, 14)}
                </text>
                <text x={x} y={y + 24} textAnchor="middle" fill="#94a3b8" fontSize="10.5">
                  {(node.role || '').slice(0, 16)}
                </text>
              </g>
            </g>
          )
        })}
      </svg>
      <div className="lx-detail-bar">
        <span>{active?.detail}</span>
        <SrcLink paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

// 5. Domain-Adaptive Mechanism Stepper (Auto-selects visual archetype!)
function MechanismStepperScene({ scene, progress, paper }) {
  const arch = scene.archetype || 'decision_boundary'
  const [slider, setSlider] = useState(55)
  const p = slider / 100

  let visual = null
  if (arch === 'attention') {
    const toks = (scene.tokens || ['Token', 'Query', 'Key', 'Value', 'Output']).slice(0, 5)
    const active = Math.min(toks.length - 1, Math.floor(p * toks.length))
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        {toks.map((t, i) => {
          const x = 110 + i * 145
          const ax = 110 + active * 145
          const weight = Math.exp(-Math.abs(i - active) * 0.7)
          return (
            <g key={i}>
              {i !== active && (
                <path
                  d={`M ${ax} 162 Q ${(ax + x) / 2} ${150 - Math.abs(i - active) * 32} ${x} 162`}
                  fill="none"
                  stroke={weight > 0.5 ? '#ff7a33' : '#60a5fa'}
                  strokeWidth={2 + weight * 4.5}
                  opacity={0.45 + weight * 0.55}
                />
              )}
              <rect
                x={x - 54} y="162" width="108" height="48" rx="10"
                fill={i === active ? '#ff6719' : '#1e293b'}
                stroke={i === active ? '#ff9f66' : '#475569'}
                strokeWidth="2"
              />
              <text x={x} y="191" textAnchor="middle" fill="#fff" fontSize="13.5" fontWeight="700">{t}</text>
            </g>
          )
        })}
      </svg>
    )
  } else if (arch === 'convolution') {
    const pos = Math.floor(p * 8.99)
    const r = Math.floor(pos / 3)
    const c = pos % 3
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        {Array.from({ length: 25 }).map((_, i) => {
          const gx = i % 5
          const gy = Math.floor(i / 5)
          const inside = gx >= c && gx < c + 3 && gy >= r && gy < r + 3
          return (
            <rect key={i} x={150 + gx * 36} y={40 + gy * 36} width="32" height="32" rx="5"
              fill={inside ? '#ff6719' : '#1e293b'} stroke={inside ? '#fff' : '#334155'} strokeWidth="1.4" opacity={inside ? 0.92 : 0.7} />
          )
        })}
        <path d="M 352 130 L 448 130" stroke="#60a5fa" strokeWidth="3" strokeDasharray="6 4" />
        {Array.from({ length: 9 }).map((_, i) => {
          const ox = i % 3
          const oy = Math.floor(i / 3)
          const lit = i <= pos
          return (
            <rect key={i} x={470 + ox * 48} y={60 + oy * 48} width="42" height="42" rx="7"
              fill={i === pos ? '#34d399' : lit ? '#1e3a5f' : '#0f172a'}
              stroke={i === pos ? '#a7f3d0' : '#334155'} strokeWidth="1.8" />
          )
        })}
        <text x="240" y="236" textAnchor="middle" fill="#cbd5e1" fontSize="12">Input Grid + 3×3 Kernel</text>
        <text x="542" y="236" textAnchor="middle" fill="#cbd5e1" fontSize="12">Output Feature Map</text>
      </svg>
    )
  } else if (arch === 'diffusion') {
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        {[0, 0.25, 0.5, 0.75, 1].map((lvl, i) => {
          const x = 90 + i * 140
          const active = Math.abs(lvl - p) < 0.14
          const clarity = 1 - lvl
          return (
            <g key={i}>
              <rect x={x - 48} y="58" width="96" height="96" rx="12" fill="#1e293b" stroke={active ? '#ff7a33' : '#334155'} strokeWidth={active ? 3 : 1.5} />
              <circle cx={x} cy="106" r={28 * clarity + 4} fill="#60a5fa" opacity={0.2 + clarity * 0.8} />
              {Array.from({ length: 14 }).map((_, k) => (
                <rect key={k} x={x - 38 + ((k * 23) % 72)} y={68 + ((k * 17) % 72)} width="6" height="6" rx="1"
                  fill="#e2e8f0" opacity={lvl * 0.85} />
              ))}
              <text x={x} y="182" textAnchor="middle" fill={active ? '#ff9f66' : '#94a3b8'} fontSize="12" fontWeight="700">
                t = {Math.round(lvl * 1000)}
              </text>
            </g>
          )
        })}
        <text x="400" y="224" textAnchor="middle" fill="#cbd5e1" fontSize="12">Forward adds noise → · ← Reverse denoises</text>
      </svg>
    )
  } else if (arch === 'robotics') {
    const stages = ['Observe', 'Encode', 'Policy', 'Act']
    const active = Math.min(3, Math.floor(p * 3.99))
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        {stages.map((s, i) => {
          const x = 130 + i * 180
          const isSel = i === active
          return (
            <g key={s}>
              {i < 3 && <line x1={x + 60} y1="115" x2={x + 120} y2="115" stroke={i < active ? '#34d399' : '#475569'} strokeWidth="2.6" />}
              <rect x={x - 60} y="75" width="120" height="80" rx="14" fill={isSel ? '#ff6719' : '#111827'} stroke={isSel ? '#ff9f66' : '#334155'} strokeWidth="2" />
              <text x={x} y="121" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="700">{s}</text>
            </g>
          )
        })}
        <path d="M 670 155 Q 400 245 130 155" fill="none" stroke="#34d399" strokeWidth="2.2" strokeDasharray="6 5" />
        <text x="400" y="222" textAnchor="middle" fill="#6ee7b7" fontSize="12">Closed-loop environment feedback</text>
      </svg>
    )
  } else if (arch === 'systems') {
    const sysNodes = (scene.nodes || ['Client', 'Scheduler', 'Worker', 'Store']).slice(0, 4)
    const active = Math.min(sysNodes.length - 1, Math.floor(p * sysNodes.length))
    const pktX = 125 + p * 550
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        <line x1="125" y1="125" x2="675" y2="125" stroke="#334155" strokeWidth="3" />
        <circle cx={pktX} cy="125" r="9" fill="#ff7a33" />
        {sysNodes.map((n, i) => {
          const x = 125 + i * 183
          const hot = i === active
          return (
            <g key={i}>
              <rect x={x - 64} y="82" width="128" height="86" rx="14" fill={hot ? '#1e293b' : '#0f172a'} stroke={hot ? '#ff7a33' : '#334155'} strokeWidth={hot ? 2.6 : 1.6} />
              <text x={x} y="122" textAnchor="middle" fill="#fff" fontSize="13.5" fontWeight="700">{n}</text>
              <text x={x} y="144" textAnchor="middle" fill={hot ? '#6ee7b7' : '#94a3b8'} fontSize="10.5">{hot ? 'processing' : 'idle'}</text>
            </g>
          )
        })}
        <text x="400" y="224" textAnchor="middle" fill="#cbd5e1" fontSize="12">Illustrative request &amp; scheduling trace</text>
      </svg>
    )
  } else if (arch === 'ray3d') {
    const rayY = 65 + p * 120
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        <polygon points="85,125 145,95 145,155" fill="#ff6719" />
        <text x="115" y="182" textAnchor="middle" fill="#cbd5e1" fontSize="11.5">Camera</text>
        <line x1="145" y1="125" x2="670" y2={rayY} stroke="#ff7a33" strokeWidth="2.5" strokeDasharray="6 4" />
        {[0.28, 0.48, 0.68, 0.85].map((t, i) => (
          <circle key={i} cx={145 + (670 - 145) * t} cy={125 + (rayY - 125) * t} r={i === 1 ? 14 : 7} fill={i === 1 ? '#60a5fa' : '#34d399'} opacity={0.45 + i * 0.14} />
        ))}
        <circle cx="430" cy="120" r="44" fill="rgba(96,165,250,0.22)" stroke="#60a5fa" strokeWidth="2" />
        <text x="430" y="218" textAnchor="middle" fill="#cbd5e1" fontSize="12">Volumetric ray sampling (density σ &amp; color)</text>
      </svg>
    )
  } else if (arch === 'retrieval') {
    const step = Math.min(2, Math.floor(p * 2.99))
    const labels = ['Query', 'Vector Index', 'Grounded Answer']
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        {labels.map((lb, i) => {
          const x = 160 + i * 240
          const hot = i === step
          return (
            <g key={lb}>
              {i < 2 && <line x1={x + 80} y1="122" x2={x + 160} y2="122" stroke={i < step ? '#34d399' : '#475569'} strokeWidth="2.6" />}
              <rect x={x - 80} y="82" width="160" height="80" rx="14" fill={hot ? '#1e293b' : '#0f172a'} stroke={hot ? '#ff7a33' : '#334155'} strokeWidth={hot ? 2.6 : 1.6} />
              <text x={x} y="127" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">{lb}</text>
            </g>
          )
        })}
        <text x="400" y="218" textAnchor="middle" fill="#cbd5e1" fontSize="12">Retrieve evidence before generating tokens</text>
      </svg>
    )
  } else {
    // Generalized smooth distribution / boundary / pipeline flow
    const slope = (p - 0.5) * 2
    visual = (
      <svg viewBox="0 0 800 250" className="lx-svg">
        <line x1="120" y1="205" x2="680" y2="205" stroke="#475569" strokeWidth="2" />
        <line x1="120" y1="35" x2="120" y2="205" stroke="#475569" strokeWidth="2" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={`a-${i}`} cx={200 + i * 32} cy={150 - (i % 3) * 24} r="9" fill="#60a5fa" opacity="0.85" />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={`b-${i}`} cx={440 + i * 34} cy={110 + (i % 3) * 22} r="9" fill="#ff7a33" opacity="0.85" />
        ))}
        <line x1={380 - slope * 65} y1="40" x2={380 + slope * 65} y2="200" stroke="#34d399" strokeWidth="3" strokeDasharray="7 5" />
        <text x="400" y="236" textAnchor="middle" fill="#cbd5e1" fontSize="12">Illustrative feature space separation</text>
      </svg>
    )
  }

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <span className="lx-badge-warn">Illustrative intuition</span>
      </div>
      {visual}
      <div className="lx-controls-row">
        <label className="lx-slider-label">
          <span>Step / parameter</span>
          <input type="range" min="0" max="100" value={slider} onChange={(e) => setSlider(+e.target.value)} />
          <span className="lx-mono">{slider}%</span>
        </label>
        <SrcLink paper={paper} page={scene.page} />
      </div>
    </div>
  )
}

// 6. 3B1B-style Mathematical Equation + Matrix Tensor Transform + 3-Level Walkthrough
function EquationWalkthroughScene({ scene, progress, paper, onViewCode }) {
  const [temp, setTemp] = useState(0.7)
  const [mathLevel, setMathLevel] = useState('beginner')
  const details = scene.variableDetails || (scene.variables || ['x', 'θ', 'y']).map((v) => ({ symbol: v, meaning: 'paper variable' }))
  const activeVar = Math.min(details.length - 1, Math.floor(progress * Math.max(1, details.length)))
  const sharpness = Math.round((1 / Math.max(0.2, temp)) * 20)
  const activeRow = Math.floor((progress * 3) % 3)
  const levelText = scene.levels?.[mathLevel] || scene.context

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <div className="lx-head-actions">
          <div className="lx-level-pills" role="group" aria-label="Explanation depth">
            {['beginner', 'intermediate', 'advanced'].map((lv) => (
              <button
                key={lv}
                type="button"
                className={mathLevel === lv ? 'on' : ''}
                onClick={() => setMathLevel(lv)}
              >
                {lv[0].toUpperCase() + lv.slice(1)}
              </button>
            ))}
          </div>
          <span className={scene.reported ? 'lx-pill-green' : 'lx-badge-warn'}>
            {scene.reported ? 'From PDF' : 'Conceptual form'}
          </span>
          {onViewCode && (
            <button
              type="button"
              className="lx-chip-btn"
              onClick={() => onViewCode({ kind: 'equation', level: mathLevel })}
            >
              View Code
            </button>
          )}
        </div>
      </div>
      <div className="lx-eq-box">
        <div className="lx-eq-text">{scene.expression}</div>
      </div>

      {/* Animated Matrix / Tensor Transformation grid synced to progress & temperature */}
      <div className="lx-tensor-strip" aria-label="Illustrative matrix transformation">
        <div className="lx-tensor-block">
          <small>Input Tensor</small>
          <div className="lx-mat-grid">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <i key={i} style={{ opacity: Math.floor(i / 3) === activeRow ? 0.95 : 0.35, background: '#60a5fa' }} />
            ))}
          </div>
        </div>
        <span className="lx-tensor-op">×</span>
        <div className="lx-tensor-block">
          <small>Weights / Scale</small>
          <div className="lx-mat-grid">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <i key={i} style={{ opacity: (i % 3) === activeRow ? 0.95 : 0.35, background: '#c084fc' }} />
            ))}
          </div>
        </div>
        <span className="lx-tensor-op">→</span>
        <div className="lx-tensor-block">
          <small>Focused Output</small>
          <div className="lx-mat-grid">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
              const hot = i === activeRow * 3 + ((activeRow + 1) % 3)
              return <i key={i} style={{ opacity: hot ? 1 : Math.max(0.12, 0.38 * temp), background: hot ? '#ff6719' : '#34d399' }} />
            })}
          </div>
        </div>
      </div>

      <div className="lx-vars-row">
        {details.slice(0, 6).map((v, i) => (
          <div key={v.symbol + i} className={`lx-var-chip ${i === activeVar ? 'active' : ''}`}>
            <strong className="lx-mono">{v.symbol}</strong>
            <span>{v.meaning}</span>
          </div>
        ))}
      </div>
      <div className="lx-eq-context">{levelText}</div>
      <div className="lx-controls-row">
        <label className="lx-slider-label">
          <span>Illustrative sharpness (τ = {temp.toFixed(2)})</span>
          <input type="range" min="0.25" max="1.6" step="0.05" value={temp} onChange={(e) => setTemp(+e.target.value)} />
          <span className="lx-mono">focus {sharpness}%</span>
        </label>
        <SrcLink paper={paper} page={scene.page} />
      </div>
    </div>
  )
}

// 7. Parameter & Scale Explorer
function ParameterExplorerScene({ scene, paper }) {
  const [scale, setScale] = useState(50)
  const params = scene.parameters || []
  const cost = Math.round(Math.pow(scale / 50, 1.8) * 100)
  const quality = Math.round(Math.min(100, 45 + Math.log1p(scale) * 12))

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <span className="lx-tag">scale & trade-offs</span>
      </div>
      {params.length > 0 && (
        <div className="lx-param-grid">
          {params.slice(0, 6).map((pm, i) => (
            <div key={i} className="lx-param-card">
              <strong className="lx-mono">{pm.display}</strong>
              <span>{pm.label}</span>
              <small>p. {pm.page}</small>
            </div>
          ))}
        </div>
      )}
      <div className="lx-tradeoff-bars">
        <div>
          <div className="lx-tb-head"><span>Illustrative capacity / quality</span><strong className="lx-mono">{quality}%</strong></div>
          <div className="lx-tb-track"><i style={{ width: `${quality}%`, background: '#34d399' }} /></div>
        </div>
        <div>
          <div className="lx-tb-head"><span>Illustrative compute / memory cost</span><strong className="lx-mono">{Math.min(100, cost / 2)}%</strong></div>
          <div className="lx-tb-track"><i style={{ width: `${Math.min(100, cost / 2)}%`, background: '#ff7a33' }} /></div>
        </div>
      </div>
      <div className="lx-controls-row">
        <label className="lx-slider-label">
          <span>Model scale</span>
          <input type="range" min="10" max="100" value={scale} onChange={(e) => setScale(+e.target.value)} />
          <span className="lx-mono">{scale}%</span>
        </label>
        <SrcLink paper={paper} page={scene.page} />
      </div>
    </div>
  )
}

// 8. Experimental Protocol Timeline
function PipelineTimelineScene({ scene, progress, paper }) {
  const [picked, setPicked] = useState(0)
  const lanes = scene.lanes || []
  const scanX = 150 + ((progress * 1.15) % 1) * 580
  const active = lanes[picked] || lanes[0]

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <span className="lx-tag">protocol</span>
      </div>
      <svg viewBox="0 0 800 245" className="lx-svg">
        {lanes.slice(0, 3).map((lane, row) => {
          const y = 48 + row * 64
          const x = 150 + (lane.start ?? 0) * 560
          const w = Math.max(120, Math.min(580 - (x - 150), (lane.span ?? 0.36) * 560))
          const col = ['#60a5fa', '#c084fc', '#34d399'][row % 3]
          const sel = picked === row
          return (
            <g key={row} onClick={() => setPicked(row)} style={{ cursor: 'pointer' }}>
              <text x="16" y={y + 24} fill={sel ? '#fff' : '#94a3b8'} fontSize="13.5" fontWeight="700">{lane.label}</text>
              <rect x={x} y={y} width={w} height="40" rx="10" fill={sel ? '#1e293b' : '#111827'} stroke={sel ? col : '#334155'} strokeWidth={sel ? 2.6 : 1.5} />
              <text x={x + w / 2} y={y + 25} textAnchor="middle" fill="#fff" fontSize="12.5" fontWeight="600">{(lane.bar || '').slice(0, 28)}</text>
            </g>
          )
        })}
        <line x1={scanX} y1="22" x2={scanX} y2="232" stroke="#ff7a33" strokeWidth="2.4" />
        <circle cx={scanX} cy="22" r="5" fill="#ff7a33" />
      </svg>
      <div className="lx-detail-bar">
        <span>{active?.detail}</span>
        <SrcLink paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

// 9. Benchmark Results Chart + Expandable Original Tables
function BenchmarkChartScene({ scene, progress, paper }) {
  const [selected, setSelected] = useState(0)
  const [showTable, setShowTable] = useState(false)
  const bars = scene.bars || []
  const tables = scene.tables || []
  const maxVal = Math.max(1, ...bars.map((b) => Math.abs(Number(b.numeric) || 1)))
  const active = bars[selected] || bars[0]

  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <div className="lx-head-actions">
          {tables.length > 0 && (
            <button type="button" className={`lx-tag ${showTable ? 'lx-tag-on' : ''}`} onClick={() => setShowTable((v) => !v)}>
              {showTable ? 'View chart' : `View Table ${tables[0].number}`}
            </button>
          )}
          <span className="lx-pill-green">Reported from PDF</span>
        </div>
      </div>
      {showTable && tables[0] ? (
        <div className="lx-table-wrap">
          <table className="lx-table">
            <thead>
              <tr>{(tables[0].headers || []).map((h, i) => <th key={i}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {(tables[0].rows || []).slice(0, 6).map((r, ri) => (
                <tr key={ri}>{r.map((c, ci) => <td key={ci}>{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : bars.length > 0 ? (
        <div className="lx-bars">
          {bars.map((b, i) => {
            const pct = Math.max(8, (Math.abs(Number(b.numeric) || 1) / maxVal) * 100 * easeOut(progress * 2.2 + 0.25))
            const isSel = i === selected
            return (
              <button key={i} type="button" className={`lx-bar-row ${isSel ? 'active' : ''}`} onClick={() => setSelected(i)}>
                <div className="lx-bar-meta">
                  <span>{b.label}</span>
                  <strong className="lx-mono">{b.display}</strong>
                </div>
                <div className="lx-tb-track">
                  <i style={{ width: `${pct}%`, background: isSel ? '#ff7a33' : '#60a5fa' }} />
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="lx-empty-metrics">
          No explicit numeric benchmark tables were automatically matched. Open the linked PDF page to verify reported results directly.
        </div>
      )}
      <div className="lx-detail-bar">
        <span>{active?.detail || 'Verify reported benchmark tables directly in the PDF.'}</span>
        <SrcLink paper={paper} page={active?.page || scene.page} />
      </div>
    </div>
  )
}

// 10. Strengths vs. Limitations Matrix
function TradeoffMatrixScene({ scene, paper }) {
  return (
    <div className="lx-canvas">
      <GridBg />
      <div className="lx-scene-head">
        <div>
          <h3>{scene.title}</h3>
          <p>{scene.subtitle}</p>
        </div>
        <span className="lx-tag">critical view</span>
      </div>
      <div className="lx-split">
        <div className="lx-split-card good">
          <div className="lx-split-top"><span className="lx-pill-green">Strengths</span></div>
          {(scene.strengths || []).map((s, i) => (
            <div key={i} className="lx-quote-item">
              <p>{s.text}</p>
              <SrcLink paper={paper} page={s.page} />
            </div>
          ))}
        </div>
        <div className="lx-split-card warn">
          <div className="lx-split-top"><span className="lx-badge-warn">Limitations</span></div>
          {(scene.limitations || []).map((s, i) => (
            <div key={i} className="lx-quote-item">
              <p>{s.text}</p>
              <SrcLink paper={paper} page={s.page} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function LectureScene({ scene, progress = 0.5, paper, onViewCode }) {
  if (!scene) return null
  switch (scene.type) {
    case 'title_hook': return <TitleHookScene scene={scene} progress={progress} paper={paper} />
    case 'concept_graph': return <ConceptGraphScene scene={scene} progress={progress} paper={paper} />
    case 'comparison_split': return <ComparisonSplitScene scene={scene} progress={progress} paper={paper} />
    case 'architecture_flow': return <ArchitectureFlowScene scene={scene} progress={progress} paper={paper} />
    case 'mechanism_stepper': return <MechanismStepperScene scene={scene} progress={progress} paper={paper} />
    case 'equation_walkthrough': return <EquationWalkthroughScene scene={scene} progress={progress} paper={paper} onViewCode={onViewCode} />
    case 'parameter_explorer': return <ParameterExplorerScene scene={scene} paper={paper} />
    case 'pipeline_timeline': return <PipelineTimelineScene scene={scene} progress={progress} paper={paper} />
    case 'benchmark_chart': return <BenchmarkChartScene scene={scene} progress={progress} paper={paper} />
    case 'tradeoff_matrix': return <TradeoffMatrixScene scene={scene} paper={paper} />
    default: return <TitleHookScene scene={scene} progress={progress} paper={paper} />
  }
}

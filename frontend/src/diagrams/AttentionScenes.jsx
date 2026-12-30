import React, { useState } from 'react'
import { Frac, Formula } from './Math'

// Bespoke interactive alphaXiv-Scroll-style scenes for "Attention Is All You Need"

const SENTENCE = ['The', 'robot', 'picked', 'up', 'the', 'cup', 'because', 'it', 'was', 'empty']
// Hand-picked teaching vectors matching Playground.jsx so the math is consistent
const EMB = [
  [0.2, 0.1, 0.1, 0],
  [1, 0, 0.2, 0.5],
  [0.1, 0.1, 1, 0],
  [0.2, 0.1, 0.1, 0],
  [0, 1.7, 0, 1],
  [0, 1.65, 0.1, 0.95],
  [0, 0, 0.1, 0.2],
  [0.15, 1.5, 0.2, 0.1],
  [0.1, 0.1, 0.4, 0],
  [0, 1, 0.3, 0.7],
]

function softmaxAttention(qIdx, temp = 1) {
  const q = EMB[qIdx]
  const scores = EMB.map((v) => v.reduce((a, b, i) => a + b * q[i], 0) / Math.sqrt(4) / temp)
  const m = Math.max(...scores)
  const exps = scores.map((s) => Math.exp(s - m))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map((e) => e / sum)
}

function AttentionPronoun({ progress }) {
  const [selected, setSelected] = useState(null)
  const autoIdx = progress < 0.35 ? 7 : progress < 0.7 ? 5 : 1
  const qIdx = selected ?? autoIdx
  const weights = softmaxAttention(qIdx, 0.45)
  const maxW = Math.max(...weights.filter((_, i) => i !== qIdx))
  // Only badge the top 2 strongest targets so percentage pills never crowd
  const topList = weights
    .map((w, i) => ({ w, i }))
    .filter((x) => x.i !== qIdx)
    .sort((a, b) => b.w - a.w)
    .slice(0, 2)
  const topTargets = new Map(topList.map((x, rank) => [x.i, rank]))

  const xOf = (i) => 52 + i * 68
  const yBase = 175

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">Which word does “{SENTENCE[qIdx]}” attend to?</div>
          <div className="dx-sub">Self-attention links distant words directly in a single hop</div>
        </div>
        <span className="dx-badge">interactive</span>
      </div>

      <div className="dx-body">
        <svg viewBox="0 0 720 225" className="dx-svg">
          {/* Layer 1: Arcs connecting selected token to all others */}
          {SENTENCE.map((_, i) => {
            if (i === qIdx) return null
            const w = weights[i]
            const norm = w / maxW
            const x1 = xOf(qIdx)
            const x2 = xOf(i)
            const dist = Math.abs(x2 - x1)
            const rank = topTargets.get(i)
            const arcH = Math.min(138, 38 + dist * 0.28 + (rank === 0 ? 18 : rank === 1 ? -6 : 0))
            const strong = topTargets.has(i) || norm > 0.65
            return (
              <path
                key={i}
                d={`M ${x1} ${yBase - 20} Q ${(x1 + x2) / 2} ${yBase - 20 - arcH} ${x2} ${yBase - 20}`}
                fill="none"
                stroke={strong ? '#2563eb' : '#94a3b8'}
                strokeWidth={strong ? 1.5 + norm * 4 : 0.8 + norm * 1.4}
                strokeOpacity={0.14 + norm * 0.82}
                strokeDasharray={strong ? 'none' : '4 4'}
                style={{ transition: 'all 0.35s ease' }}
              />
            )
          })}

          {/* Layer 2: Token boxes */}
          {SENTENCE.map((word, i) => {
            const w = weights[i]
            const isQ = i === qIdx
            const isHot = !isQ && w / maxW > 0.45
            const x = xOf(i)
            return (
              <g
                key={word + i}
                className="dx-node-btn"
                onClick={() => setSelected(i)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={x - 30}
                  y={yBase - 18}
                  width="60"
                  height="34"
                  rx="8"
                  fill={isQ ? '#0f172a' : isHot ? '#dbeafe' : '#ffffff'}
                  stroke={isQ ? '#0f172a' : isHot ? '#2563eb' : '#cbd5e1'}
                  strokeWidth={isQ || isHot ? 2 : 1.2}
                />
                <text
                  x={x}
                  y={yBase + 4}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight={isQ || isHot ? 700 : 500}
                  fill={isQ ? '#f8fafc' : isHot ? '#1e3a8a' : '#334155'}
                >
                  {word}
                </text>
                <rect
                  x={x - 24}
                  y={yBase + 22}
                  width={Math.max(3, 48 * w)}
                  height="4"
                  rx="2"
                  fill={isQ ? '#64748b' : isHot ? '#2563eb' : '#cbd5e1'}
                />
              </g>
            )
          })}

          {/* Layer 3: Top percentage pills rendered on top of every arc so nothing crosses them */}
          {topList.map(({ w, i }, rank) => {
            const x1 = xOf(qIdx)
            const x2 = xOf(i)
            const dist = Math.abs(x2 - x1)
            const arcH = Math.min(138, 38 + dist * 0.28 + (rank === 0 ? 18 : -6))
            const pillX = (x1 + x2) / 2 + (rank === 0 ? -16 : 18)
            const pillY = yBase - 20 - arcH * 0.56 + (rank === 0 ? -14 : 6)
            return (
              <g key={'pill-' + i}>
                <rect
                  x={pillX - 21}
                  y={pillY - 10}
                  width="42"
                  height="19"
                  rx="9.5"
                  fill="#2563eb"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={pillX}
                  y={pillY + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#fff"
                >
                  {Math.round(w * 100)}%
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="dx-foot">
        <span className="dx-hint">Click any word to inspect its attention weights (toy vectors)</span>
        <div className="dx-controls">
          {['robot', 'cup', 'it'].map((w) => {
            const idx = SENTENCE.indexOf(w)
            return (
              <button
                key={w}
                type="button"
                className="dx-btn"
                aria-pressed={qIdx === idx}
                onClick={() => setSelected(idx)}
              >
                “{w}”
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function AttentionTimeline({ progress }) {
  const [mode, setMode] = useState('both')
  const words = ['The', 'robot', 'lifted', 'the', 'cup', 'quickly']
  const scanX = 135 + ((progress * 1.15) % 1) * 530

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">Sequential RNN vs. Parallel Transformer</div>
          <div className="dx-sub">
            {mode === 'rnn'
              ? 'one word at a time — later words must wait'
              : mode === 'tx'
                ? 'every word connects simultaneously'
                : 'comparing latency across the same 6-token sentence'}
          </div>
        </div>
        <span className="dx-badge">timeline</span>
      </div>

      <div className="dx-body">
        <svg viewBox="0 0 700 220" className="dx-svg">
          {/* Guide rails */}
          <line x1="120" y1="68" x2="670" y2="68" stroke="#e2e8f0" strokeWidth="1.5" />
          <line x1="120" y1="158" x2="670" y2="158" stroke="#e2e8f0" strokeWidth="1.5" />

          {/* RNN lane */}
          <g opacity={mode === 'tx' ? 0.25 : 1} style={{ transition: 'opacity 0.25s' }}>
            <text x="18" y="72" fontSize="13" fontWeight="700" fill="#475569">
              RNN
            </text>
            <text x="18" y="88" fontSize="9.5" fill="#94a3b8">
              sequential
            </text>
            {words.map((w, i) => {
              const x = 135 + i * 86
              const done = scanX > x + 36
              const active = scanX >= x && scanX <= x + 76
              return (
                <g key={w}>
                  <rect
                    x={x}
                    y="46"
                    width="74"
                    height="44"
                    rx="7"
                    fill={active ? '#fed7aa' : done ? '#f1f5f9' : '#e2e8f0'}
                    stroke={active ? '#ea580c' : done ? '#cbd5e1' : '#cbd5e1'}
                    strokeWidth={active ? 2 : 1}
                  />
                  <text
                    x={x + 37}
                    y="66"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill={active ? '#9a3412' : '#475569'}
                  >
                    {w}
                  </text>
                  <text
                    x={x + 37}
                    y="80"
                    textAnchor="middle"
                    fontSize="8.8"
                    fill={active ? '#c2410c' : '#94a3b8'}
                  >
                    {active ? 'active' : done ? 'done' : 'wait'}
                  </text>
                  {i < words.length - 1 && (
                    <path d={`M ${x + 74} 68 L ${x + 86} 68`} stroke="#94a3b8" strokeWidth="1.5" />
                  )}
                </g>
              )
            })}
          </g>

          {/* Transformer lane */}
          <g opacity={mode === 'rnn' ? 0.25 : 1} style={{ transition: 'opacity 0.25s' }}>
            <text x="18" y="156" fontSize="13" fontWeight="700" fill="#0284c7">
              Transformer
            </text>
            <text x="18" y="172" fontSize="9.5" fill="#64748b">
              parallel
            </text>
            {/* Full-width parallel attention block */}
            <rect
              x="135"
              y="128"
              width="504"
              height="60"
              rx="10"
              fill="#e0f2fe"
              stroke="#0284c7"
              strokeWidth="1.6"
            />
            {words.map((w, i) => {
              const x = 152 + i * 80
              const active = scanX >= 135 && scanX <= 639
              return (
                <g key={w}>
                  <rect
                    x={x}
                    y="140"
                    width="64"
                    height="36"
                    rx="6"
                    fill={active ? '#0284c7' : '#ffffff'}
                    stroke="#0284c7"
                    strokeWidth="1.2"
                  />
                  <text
                    x={x + 32}
                    y="162"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={active ? '#fff' : '#0369a1'}
                  >
                    {w}
                  </text>
                </g>
              )
            })}
            {/* All-to-all connection curve hint */}
            <path
              d="M 184 140 Q 387 108 584 140"
              fill="none"
              stroke="#0284c7"
              strokeWidth="1.4"
              strokeDasharray="4 4"
              className="dx-playhead-pulse"
            />
          </g>

          {/* Moving vertical playhead */}
          <line x1={scanX} y1="22" x2={scanX} y2="205" stroke="#0f172a" strokeWidth="2" />
          <circle cx={scanX} cy="22" r="4" fill="#0f172a" />
          <text x={Math.min(scanX + 6, 610)} y="31" fontSize="9" fontWeight="700" fill="#0f172a">
            t = {Math.round(((scanX - 135) / 530) * 6)}
          </text>
        </svg>
      </div>

      <div className="dx-foot">
        <span className="dx-hint">Vertical line shows time step during training</span>
        <div className="dx-controls">
          {[
            ['both', 'Compare'],
            ['rnn', 'RNN only'],
            ['tx', 'Transformer only'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              className="dx-btn"
              aria-pressed={mode === k}
              onClick={() => setMode(k)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function AttentionMathCard({ progress }) {
  const [qIdx, setQIdx] = useState(7) // "it"
  const [temp, setTemp] = useState(0.55)
  const keys = [
    { i: 5, label: 'cup' },
    { i: 1, label: 'robot' },
    { i: 2, label: 'picked' },
    { i: 9, label: 'empty' },
  ]
  const rawScores = keys.map(
    (k) => EMB[k.i].reduce((a, b, idx) => a + b * EMB[qIdx][idx], 0) / Math.sqrt(4),
  )
  const scaled = rawScores.map((s) => Math.exp(s / temp))
  const total = scaled.reduce((a, b) => a + b, 0)
  const probs = scaled.map((v) => v / total)
  const avg = 1 / keys.length
  const best = Math.max(...probs)

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">
            Scaled Dot-Product ·{' '}
            <Formula>
              <span style={{ color: '#c0f878' }}>softmax</span>(
              <Frac num="QKᵀ" den="√dₖ" />) V
            </Formula>
          </div>
          <div className="dx-sub">
            Query token: “{SENTENCE[qIdx]}” — softmax turns raw scores into weights summing to 1.00
          </div>
        </div>
        <span className="dx-badge dx-lime">worked example</span>
      </div>

      <div className="dx-body">
        <div className="dx-matrix">
          <div className="dx-matrix-row dx-matrix-head">
            <span>Query × Key</span>
            <span style={{ textAlign: 'center' }}>score</span>
            <span style={{ textAlign: 'center' }}>weight</span>
            <span style={{ textAlign: 'right' }}>vs. avg</span>
          </div>
          {keys.map((k, idx) => {
            const w = probs[idx]
            const diff = w - avg
            const good = w >= best - 0.02
            const ok = w > avg
            return (
              <div
                key={k.label}
                className={`dx-matrix-row ${good ? 'ok' : ok ? 'neutral' : 'bad'} ${
                  Math.floor(progress * 4) === idx ? 'selected' : ''
                }`}
                onClick={() => setQIdx(k.i)}
              >
                <span className="dx-mono">
                  <span style={{ opacity: 0.65 }}>{SENTENCE[qIdx]}</span>
                  {' · '}
                  <strong style={{ color: '#fff' }}>{k.label}</strong>
                </span>
                <span style={{ textAlign: 'center' }}>
                  <span className="dx-pill-val dx-mono">{rawScores[idx].toFixed(2)}</span>
                </span>
                <span
                  className="dx-mono"
                  style={{
                    textAlign: 'center',
                    fontWeight: 700,
                    color: good ? '#6ee7b7' : ok ? '#93c5fd' : '#fca5a5',
                  }}
                >
                  {(w * 100).toFixed(0)}%
                </span>
                <span
                  className="dx-mono"
                  style={{
                    textAlign: 'right',
                    fontWeight: 700,
                    color: diff >= 0 ? '#6ee7b7' : '#fca5a5',
                  }}
                >
                  {diff >= 0 ? '+' : ''}
                  {(diff * 100).toFixed(0)}%
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="dx-foot">
        <label className="dx-slider-wrap">
          <span>Temp {temp.toFixed(2)}</span>
          <input
            type="range"
            className="dx-slider"
            min="0.2"
            max="1.8"
            step="0.05"
            value={temp}
            onChange={(e) => setTemp(+e.target.value)}
          />
        </label>
        <div className="dx-controls">
          {[7, 5, 1].map((idx) => (
            <button
              key={idx}
              type="button"
              className="dx-btn"
              aria-pressed={qIdx === idx}
              onClick={() => setQIdx(idx)}
            >
              Q = “{SENTENCE[idx]}”
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function AttentionMultiHead({ progress }) {
  const [head, setHead] = useState(0)
  const roles = [
    { name: 'Head 1 · Pronoun', color: '#2563eb', desc: 'it → cup' },
    { name: 'Head 2 · Subject', color: '#7c3aed', desc: 'picked → robot' },
    { name: 'Head 3 · Adjective', color: '#059669', desc: 'empty → cup' },
    { name: 'Head 4 · Position', color: '#d97706', desc: 'previous token' },
  ]
  const activeHead = roles[head % roles.length]

  const waves = [0.22, 0.52, 1.0].map((freq, idx) => {
    const pts = Array.from({ length: 65 }, (_, x) => {
      const t = x / 64
      const y = 32 + Math.sin(t * Math.PI * 2 * (1 + freq * 4) + progress * 2) * (16 - idx * 2)
      return `${40 + t * 290},${165 + y - 24}`
    }).join(' ')
    return { pts, color: ['#2563eb', '#7c3aed', '#059669'][idx] }
  })

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">8 Parallel Attention Heads + Position Waves</div>
          <div className="dx-sub">Each head learns a different relationship; sine waves encode order</div>
        </div>
        <span className="dx-badge" style={{ background: activeHead.color, color: '#fff' }}>
          {activeHead.desc}
        </span>
      </div>

      <div className="dx-body">
        <svg viewBox="0 0 700 220" className="dx-svg">
          {/* Left: 8 heads parallel matrix */}
          <text x="20" y="24" fontSize="11" fontWeight="700" fill="#475569">
            Multi-Head Subspaces
          </text>
          {Array.from({ length: 8 }, (_, i) => {
            const col = i % 4
            const row = Math.floor(i / 4)
            const x = 20 + col * 82
            const y = 38 + row * 56
            const r = roles[i % 4]
            const selected = i % 4 === head % 4
            return (
              <g
                key={i}
                className="dx-node-btn"
                onClick={() => setHead(i % 4)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={x}
                  y={y}
                  width="72"
                  height="44"
                  rx="8"
                  fill={selected ? r.color : '#f1f5f9'}
                  stroke={selected ? r.color : '#cbd5e1'}
                  strokeWidth={selected ? 2 : 1}
                />
                <text
                  x={x + 36}
                  y={y + 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={selected ? '#fff' : '#334155'}
                >
                  H{i + 1}
                </text>
                <text
                  x={x + 36}
                  y={y + 34}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill={selected ? 'rgba(255,255,255,0.88)' : '#64748b'}
                >
                  {r.name.split('· ')[1]}
                </text>
              </g>
            )
          })}

          {/* Positional encoding sine waves */}
          <text x="40" y="152" fontSize="11" fontWeight="700" fill="#475569">
            Positional Encoding (sin / cos waves)
          </text>
          <rect x="30" y="158" width="310" height="48" rx="8" fill="#ffffff" stroke="#cbd5e1" />
          {waves.map((w, i) => (
            <polyline key={i} points={w.pts} fill="none" stroke={w.color} strokeWidth="2" opacity="0.85" />
          ))}

          {/* Right: Concat -> Linear output */}
          <path d="M 358 96 L 410 96" stroke="#0f172a" strokeWidth="2" markerEnd="url(#dx-arr)" />
          <defs>
            <marker id="dx-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#0f172a" />
            </marker>
          </defs>
          <rect x="415" y="42" width="258" height="162" rx="12" fill="#0f172a" />
          <text x="544" y="68" textAnchor="middle" fontSize="12" fontWeight="700" fill="#c0f878">
            Concatenate + Linear
          </text>
          <text x="544" y="88" textAnchor="middle" fontSize="10" fill="#94a3b8">
            8 × 64-dim heads → 512-dim vector
          </text>
          {roles.map((r, i) => (
            <g key={r.name}>
              <rect
                x="438"
                y={104 + i * 22}
                width="212"
                height="16"
                rx="4"
                fill={i === head % 4 ? r.color : '#1e293b'}
              />
              <text
                x="448"
                y={115 + i * 22}
                fontSize="9.5"
                fontWeight="600"
                fill={i === head % 4 ? '#fff' : '#cbd5e1'}
              >
                {r.name}
              </text>
              <text x="642" y={115 + i * 22} textAnchor="end" fontSize="9" fill="#f8fafc" opacity="0.9">
                {r.desc}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="dx-foot">
        <span className="dx-hint">Click any head block to highlight its subspace</span>
        <div className="dx-controls">
          {roles.map((r, i) => (
            <button
              key={r.name}
              type="button"
              className="dx-btn"
              aria-pressed={head % 4 === i}
              onClick={() => setHead(i)}
            >
              {r.name.split('· ')[1]}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function AttentionDecoderMask({ progress }) {
  const [step, setStep] = useState(null)
  const tokens = ['<start>', 'Der', 'Roboter', 'hob']
  const cur = step ?? Math.min(3, Math.floor(progress * 4))

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">Masked Decoder · Step-by-Step Translation</div>
          <div className="dx-sub">Future tokens are hidden (−∞) so the model cannot peek ahead</div>
        </div>
        <span className="dx-badge dx-accent">step {cur + 1} / 4</span>
      </div>

      <div className="dx-body">
        <svg viewBox="0 0 700 220" className="dx-svg">
          {/* Encoder box */}
          <rect x="24" y="54" width="175" height="126" rx="12" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.8" />
          <text x="111" y="78" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0369a1">
            Encoder (EN)
          </text>
          {['The', 'robot', 'lifted', 'cup'].map((w, i) => (
            <g key={w}>
              <rect x="40" y={90 + i * 20} width="143" height="16" rx="4" fill="#ffffff" />
              <text x="111" y={102 + i * 20} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0f172a">
                {w}
              </text>
            </g>
          ))}

          {/* Cross attention arrow */}
          <path d="M 199 116 L 260 116" stroke="#0284c7" strokeWidth="2.4" strokeDasharray="5 4" className="dx-playhead-pulse" />
          <text x="229" y="106" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0369a1">
            K, V
          </text>

          {/* Causal mask triangular matrix */}
          <text x="366" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
            Causal Self-Attention Mask
          </text>
          {tokens.map((rowTok, r) => (
            <g key={rowTok}>
              <text x="275" y={70 + r * 36} textAnchor="end" fontSize="9.5" fontWeight={r === cur ? 700 : 500} fill="#334155">
                {rowTok}
              </text>
              {tokens.map((colTok, c) => {
                const allowed = c <= r
                const activeRow = r === cur
                return (
                  <g
                    key={colTok}
                    onClick={() => setStep(r)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={284 + c * 42}
                      y={50 + r * 36}
                      width="36"
                      height="30"
                      rx="5"
                      fill={
                        allowed
                          ? activeRow
                            ? '#2563eb'
                            : '#bfdbfe'
                          : '#e2e8f0'
                      }
                      stroke={activeRow && allowed ? '#1e3a8a' : '#cbd5e1'}
                      strokeWidth={activeRow ? 1.8 : 1}
                    />
                    <text
                      x={302 + c * 42}
                      y={69 + r * 36}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill={allowed ? (activeRow ? '#fff' : '#1e3a8a') : '#94a3b8'}
                    >
                      {allowed ? '✓' : '−∞'}
                    </text>
                  </g>
                )
              })}
            </g>
          ))}

          {/* Predicted output lane */}
          <path d="M 465 116 L 515 116" stroke="#0f172a" strokeWidth="2" />
          <rect x="520" y="54" width="156" height="126" rx="12" fill="#0f172a" />
          <text x="598" y="78" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#c0f878">
            Generated Output
          </text>
          {['Der', 'Roboter', 'hob', 'den'].map((w, i) => (
            <g key={w} opacity={i <= cur ? 1 : 0.2}>
              <rect
                x="536"
                y={90 + i * 20}
                width="124"
                height="16"
                rx="4"
                fill={i === cur ? '#c0f878' : '#1e293b'}
              />
              <text
                x="598"
                y={102 + i * 20}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={i === cur ? '#0f172a' : '#e2e8f0'}
              >
                {i <= cur ? w : '???'}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="dx-foot">
        <span className="dx-hint">Click any row in the mask to step the decoder</span>
        <div className="dx-controls">
          {[0, 1, 2, 3].map((i) => (
            <button
              key={i}
              type="button"
              className="dx-btn"
              aria-pressed={cur === i}
              onClick={() => setStep(i)}
            >
              t={i + 1}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function AttentionBenchmark({ progress }) {
  const [seqLen, setSeqLen] = useState(1024)
  const relCost = (seqLen / 512) ** 2
  const bars = [
    { label: 'ByteNet (CNN)', val: 23.75, color: '#64748b' },
    { label: 'GNMT + RL (RNN)', val: 24.6, color: '#64748b' },
    { label: 'Transformer Base', val: 27.3, color: '#3b82f6' },
    { label: 'Transformer Big', val: 28.4, color: '#c0f878' },
  ]

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">WMT 2014 EN→DE BLEU & Quadratic Cost</div>
          <div className="dx-sub">Higher translation quality, but self-attention scales as O(n²·d)</div>
        </div>
        <span className="dx-badge dx-lime">Table 1 & 2</span>
      </div>

      <div className="dx-body">
        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 16, width: '100%', alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 8 }}>
            {bars.map((b, i) => {
              const pct = (b.val / 32) * 100 * Math.min(1, progress * 2.5 + 0.35)
              return (
                <div key={b.label} style={{ display: 'grid', gap: 3 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(8.5px,1.25cqw,11.5px)' }}>
                    <span style={{ opacity: 0.86 }}>{b.label}</span>
                    <strong className="dx-mono" style={{ color: i === 3 ? '#c0f878' : '#e2e8f0' }}>
                      {b.val.toFixed(1)} BLEU
                    </strong>
                  </div>
                  <div className="dx-bar-track">
                    <div className="dx-bar-fill" style={{ width: `${pct}%`, background: b.color }} />
                  </div>
                </div>
              )
            })}
          </div>

          <div
            style={{
              background: '#111827',
              border: '1px solid #1f2937',
              borderRadius: 10,
              padding: '10px 12px',
              display: 'grid',
              gap: 6,
            }}
          >
            <span style={{ fontSize: 'clamp(8px,1.1cqw,10px)', opacity: 0.65, textTransform: 'uppercase' }}>
              Attention matrix size
            </span>
            <strong className="dx-mono" style={{ fontSize: 'clamp(13px,2.2cqw,21px)', color: relCost > 16 ? '#fca5a5' : '#c0f878' }}>
              {((seqLen * seqLen) / 1e6).toFixed(2)}M pairs
            </strong>
            <span style={{ fontSize: 'clamp(8px,1.15cqw,10.5px)', opacity: 0.72 }}>
              At n = {seqLen} tokens, pairwise attention is{' '}
              <b>{relCost.toFixed(1)}×</b> the cost of n = 512.
            </span>
            <svg viewBox="0 0 180 48" style={{ width: '100%', height: 42 }}>
              <path
                d={`M 4 44 Q 95 42 176 4`}
                fill="none"
                stroke="#334155"
                strokeWidth="2"
              />
              <circle
                cx={4 + ((seqLen - 256) / (4096 - 256)) * 172}
                cy={44 - ((seqLen / 4096) ** 2) * 40}
                r="5"
                fill={relCost > 16 ? '#f87171' : '#c0f878'}
              />
            </svg>
          </div>
        </div>
      </div>

      <div className="dx-foot">
        <label className="dx-slider-wrap">
          <span>Context n = {seqLen}</span>
          <input
            type="range"
            className="dx-slider"
            min="256"
            max="4096"
            step="256"
            value={seqLen}
            onChange={(e) => setSeqLen(+e.target.value)}
          />
        </label>
        <span className="dx-hint">EN→FR Transformer Big reached 41.8 BLEU</span>
      </div>
    </div>
  )
}

export function AttentionScene({ slideIndex, progress }) {
  switch (slideIndex) {
    case 0:
      return <AttentionPronoun progress={progress} />
    case 1:
      return <AttentionTimeline progress={progress} />
    case 2:
      return <AttentionMathCard progress={progress} />
    case 3:
      return <AttentionMultiHead progress={progress} />
    case 4:
      return <AttentionDecoderMask progress={progress} />
    default:
      return <AttentionBenchmark progress={progress} />
  }
}

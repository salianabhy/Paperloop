import React, { useState, useEffect, useRef } from 'react'

// ─────────────────────────────── NeRF ───────────────────────────────
function NerfScene({ slideIndex, progress }) {
  const [camAngle, setCamAngle] = useState(50)
  const [rayY, setRayY] = useState(110)

  if (slideIndex === 0) {
    const t = camAngle / 100
    const cx = 130 + t * 440
    const cy = 175 - Math.sin(t * Math.PI) * 78
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Slide a virtual camera between two photos</div>
            <div className="dx-sub">NeRF synthesizes unseen viewpoints along a continuous arc</div>
          </div>
          <span className="dx-badge">view synthesis</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 220" className="dx-svg">
            <path d="M 130 175 Q 350 20 570 175" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="6 5" />
            {/* 3D object in center */}
            <ellipse cx="350" cy="175" rx="56" ry="16" fill="#e2e8f0" />
            <polygon points="350,86 392,130 350,168 308,130" fill="#0d9488" opacity="0.88" />
            <polygon points="350,86 392,130 350,126" fill="#5eead4" opacity="0.9" />
            {/* Known Photo A & B */}
            <rect x="88" y="152" width="84" height="44" rx="8" fill="#0f172a" />
            <text x="130" y="172" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">Photo A</text>
            <text x="130" y="186" textAnchor="middle" fontSize="9" fill="#94a3b8">known pose</text>
            <rect x="528" y="152" width="84" height="44" rx="8" fill="#0f172a" />
            <text x="570" y="172" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">Photo B</text>
            <text x="570" y="186" textAnchor="middle" fontSize="9" fill="#94a3b8">known pose</text>
            {/* Virtual camera sightline */}
            <line x1={cx} y1={cy} x2="350" y2="128" stroke="#0d9488" strokeWidth="2.5" strokeDasharray="4 4" className="dx-playhead-pulse" />
            <circle cx={cx} cy={cy} r="14" fill="#0d9488" stroke="#fff" strokeWidth="3" />
            <text x={cx} y={cy - 20} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f766e">
              Virtual Cam ({Math.round((t - 0.5) * 90)}°)
            </text>
          </svg>
        </div>
        <div className="dx-foot">
          <label className="dx-slider-wrap">
            <span>Camera angle</span>
            <input type="range" className="dx-slider" min="0" max="100" value={camAngle} onChange={(e) => setCamAngle(+e.target.value)} />
          </label>
          <span className="dx-hint">Drag to synthesize intermediate viewpoints</span>
        </div>
      </div>
    )
  }

  if (slideIndex === 1) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">5D Coordinate → MLP → Density & Color</div>
            <div className="dx-sub">A neural network stores the entire scene continuously in its weights</div>
          </div>
          <span className="dx-badge">schematic</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 220" className="dx-svg">
            <rect x="26" y="42" width="160" height="58" rx="10" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.6" />
            <text x="106" y="68" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0369a1">3D Point</text>
            <text x="106" y="86" textAnchor="middle" fontSize="11" fontFamily="monospace" fill="#0f172a">(x, y, z)</text>
            <rect x="26" y="122" width="160" height="58" rx="10" fill="#fef3c7" stroke="#d97706" strokeWidth="1.6" />
            <text x="106" y="148" textAnchor="middle" fontSize="12" fontWeight="700" fill="#b45309">View Direction</text>
            <text x="106" y="166" textAnchor="middle" fontSize="11" fontFamily="monospace" fill="#0f172a">(θ, φ)</text>

            <path d="M 186 71 L 258 100" stroke="#0f172a" strokeWidth="2" />
            <path d="M 186 151 L 258 122" stroke="#0f172a" strokeWidth="2" />

            <rect x="260" y="48" width="176" height="126" rx="14" fill="#0f172a" />
            <text x="348" y="86" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5eead4">NeRF MLP</text>
            <text x="348" y="108" textAnchor="middle" fontSize="10" fill="#cbd5e1">8 fully-connected layers</text>
            <circle cx={292 + ((progress * 110) % 110)} cy="138" r="5" fill="#c0f878" />
            <line x1="292" y1="138" x2="404" y2="138" stroke="#334155" strokeWidth="2" />

            <path d="M 436 96 L 502 74" stroke="#0f172a" strokeWidth="2" />
            <path d="M 436 128 L 502 150" stroke="#0f172a" strokeWidth="2" />

            <rect x="506" y="42" width="166" height="58" rx="10" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.6" />
            <text x="589" y="68" textAnchor="middle" fontSize="12" fontWeight="700" fill="#15803d">Density σ</text>
            <text x="589" y="86" textAnchor="middle" fontSize="10.5" fill="#166534">how opaque is this spot?</text>

            <rect x="506" y="122" width="166" height="58" rx="10" fill="#fce7f3" stroke="#db2777" strokeWidth="1.6" />
            <text x="589" y="148" textAnchor="middle" fontSize="12" fontWeight="700" fill="#be185d">Color (R, G, B)</text>
            <text x="589" y="166" textAnchor="middle" fontSize="10.5" fill="#9d174d">view-dependent shading</text>
          </svg>
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Density depends only on (x,y,z); color also depends on view angle</span>
        </div>
      </div>
    )
  }

  if (slideIndex === 2) {
    // Interactive ray marching across 2 translucent spheres
    const d1 = Math.max(0, 1 - Math.abs(rayY - 92) / 38)
    const d2 = Math.max(0, 1 - Math.abs(rayY - 128) / 44)
    const a1 = d1 * 0.85
    const a2 = d2 * 0.92
    const w1 = a1
    const w2 = (1 - a1) * a2
    const r = Math.round(244 * w1 + 59 * w2 + 241 * (1 - w1 - w2))
    const g = Math.round(63 * w1 + 130 * w2 + 245 * (1 - w1 - w2))
    const b = Math.round(94 * w1 + 246 * w2 + 249 * (1 - w1 - w2))
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Volume Rendering Along a Single Ray</div>
            <div className="dx-sub">Nearby dense objects occlude colors behind them via transmittance Tᵢ</div>
          </div>
          <span className="dx-badge" style={{ background: `rgb(${r},${g},${b})`, color: w1 + w2 > 0.45 ? '#fff' : '#0f172a' }}>
            pixel RGB({r},{g},{b})
          </span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 220" className="dx-svg">
            <rect x="46" y={rayY - 26} width="54" height="52" rx="10" fill="#0f172a" />
            <text x="73" y={rayY + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">Cam</text>
            <rect x="130" y="34" width="12" height="152" rx="4" fill="#cbd5e1" />
            <rect x="128" y={rayY - 8} width="16" height="16" rx="3" fill={`rgb(${r},${g},${b})`} stroke="#0f172a" strokeWidth="2" />
            {/* Ray */}
            <line x1="100" y1={rayY} x2="640" y2={rayY} stroke="#0f172a" strokeWidth="2" strokeDasharray="5 4" />
            {/* Sample dots along ray */}
            {[220, 290, 360, 430, 500, 570].map((sx) => (
              <circle key={sx} cx={sx} cy={rayY} r="4" fill="#0f172a" opacity="0.65" />
            ))}
            {/* Spheres */}
            <circle cx="330" cy="92" r="40" fill="#f43f5e" opacity="0.72" />
            <text x="330" y="42" textAnchor="middle" fontSize="10" fontWeight="700" fill="#e11d48">Front ({Math.round(w1 * 100)}%)</text>
            <circle cx="495" cy="128" r="48" fill="#3b82f6" opacity="0.68" />
            <text x="495" y="192" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1d4ed8">Back ({Math.round(w2 * 100)}%)</text>
          </svg>
        </div>
        <div className="dx-foot">
          <label className="dx-slider-wrap">
            <span>Move ray</span>
            <input type="range" className="dx-slider" min="60" max="165" value={rayY} onChange={(e) => setRayY(+e.target.value)} />
          </label>
          <span className="dx-hint">Notice how the front object hides the back sphere</span>
        </div>
      </div>
    )
  }

  if (slideIndex === 3) {
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">Training Loop: Render → Compare → Update</div>
            <div className="dx-sub">Differentiable volume rendering lets pixel error flow back to the MLP</div>
          </div>
          <span className="dx-badge dx-lime">backprop</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 210" className="dx-svg">
            {[
              { x: 42, title: '1. Render', sub: 'ray march RGB̂', bg: '#1e293b', stroke: '#38bdf8' },
              { x: 262, title: '2. Compare', sub: '‖RGB̂ − photo‖²', bg: '#1e293b', stroke: '#f59e0b' },
              { x: 482, title: '3. Update', sub: 'adjust weights θ', bg: '#1e293b', stroke: '#c0f878' },
            ].map((b, i) => {
              const active = Math.floor(progress * 3) % 3 === i
              return (
                <g key={b.title}>
                  <rect x={b.x} y="56" width="176" height="90" rx="12" fill={active ? b.stroke : b.bg} stroke={b.stroke} strokeWidth="2" />
                  <text x={b.x + 88} y="96" textAnchor="middle" fontSize="14" fontWeight="700" fill={active ? '#0f172a' : '#fff'}>
                    {b.title}
                  </text>
                  <text x={b.x + 88} y="118" textAnchor="middle" fontSize="11" fill={active ? '#1e293b' : '#94a3b8'}>
                    {b.sub}
                  </text>
                </g>
              )
            })}
            <path d="M 218 100 L 260 100" stroke="#94a3b8" strokeWidth="2" />
            <path d="M 438 100 L 480 100" stroke="#94a3b8" strokeWidth="2" />
            <path d="M 570 146 Q 350 202 130 146" fill="none" stroke="#c0f878" strokeWidth="2" strokeDasharray="5 5" className="dx-playhead-pulse" />
            <text x="350" y="190" textAnchor="middle" fontSize="10" fill="#c0f878">repeat for ~12h per scene</text>
          </svg>
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">Synthetic Scene Quality (PSNR)</div>
          <div className="dx-sub">Sharp novel views, but each new scene requires hours of optimization</div>
        </div>
        <span className="dx-badge dx-lime">Table 1</span>
      </div>
      <div className="dx-body" style={{ display: 'grid', gap: 12 }}>
        {[
          { label: 'SRN', val: 22.26, color: '#64748b' },
          { label: 'NV', val: 26.05, color: '#64748b' },
          { label: 'LLFF', val: 24.88, color: '#38bdf8' },
          { label: 'NeRF (Ours)', val: 31.01, color: '#c0f878' },
        ].map((b, i) => (
          <div key={b.label} style={{ display: 'grid', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px,1.3cqw,12px)' }}>
              <span>{b.label}</span>
              <strong className="dx-mono" style={{ color: i === 3 ? '#c0f878' : '#e2e8f0' }}>{b.val.toFixed(2)} dB</strong>
            </div>
            <div className="dx-bar-track">
              <div className="dx-bar-fill" style={{ width: `${(b.val / 35) * 100}%`, background: b.color }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─────────────────────────────── Diffusion (DDPM) ───────────────────────────────
function NoiseCanvas({ noiseLevel }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')
    const w = c.width, h = c.height
    ctx.clearRect(0, 0, w, h)
    // Crisp geometric landscape base
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#0ea5e9')
    grad.addColorStop(0.65, '#fef3c7')
    grad.addColorStop(1, '#10b981')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.arc(w * 0.72, h * 0.3, h * 0.16, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1e3a8a'
    ctx.beginPath()
    ctx.moveTo(0, h)
    ctx.lineTo(w * 0.35, h * 0.42)
    ctx.lineTo(w * 0.68, h)
    ctx.fill()
    ctx.fillStyle = '#0f766e'
    ctx.beginPath()
    ctx.moveTo(w * 0.38, h)
    ctx.lineTo(w * 0.74, h * 0.5)
    ctx.lineTo(w, h)
    ctx.fill()

    // Blend Gaussian-like deterministic noise
    if (noiseLevel > 0) {
      const img = ctx.getImageData(0, 0, w, h)
      const d = img.data
      let seed = 42
      const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296)
      for (let i = 0; i < d.length; i += 4) {
        const n = (rand() + rand() - 1) * 255
        const r = rand() * 255, g = rand() * 255, b = rand() * 255
        const a = noiseLevel
        d[i] = d[i] * (1 - a) + Math.min(255, Math.max(0, r + n * 0.2)) * a
        d[i + 1] = d[i + 1] * (1 - a) + Math.min(255, Math.max(0, g + n * 0.2)) * a
        d[i + 2] = d[i + 2] * (1 - a) + Math.min(255, Math.max(0, b + n * 0.2)) * a
      }
      ctx.putImageData(img, 0, 0)
    }
  }, [noiseLevel])
  return <canvas ref={ref} width={240} height={150} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }} />
}

function DiffusionScene({ slideIndex, progress }) {
  const [tVal, setTVal] = useState(null)
  const noise = tVal !== null ? tVal / 1000 : slideIndex === 3 ? Math.max(0, 1 - progress * 1.15) : progress * 0.95

  if (slideIndex === 0 || slideIndex === 3) {
    const rev = slideIndex === 3
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">{rev ? 'Reverse Diffusion: Static → Image' : 'Forward Diffusion: Image → Static'}</div>
            <div className="dx-sub">{rev ? 'Start from pure noise, remove predicted noise step by step' : 'Gradually add Gaussian noise across T = 1,000 steps'}</div>
          </div>
          <span className="dx-badge dx-accent">t = {Math.round(noise * 1000)}</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: 16, alignItems: 'center' }}>
          <div style={{ aspectRatio: '16/10', overflow: 'hidden', borderRadius: 10, border: '1px solid #cbd5e1' }}>
            <NoiseCanvas noiseLevel={noise} />
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 'clamp(9px,1.25cqw,12px)', color: '#475569' }}>
              <b>Signal remaining:</b> {Math.round((1 - noise) * 100)}%
            </div>
            <div className="dx-bar-track">
              <div className="dx-bar-fill" style={{ width: `${(1 - noise) * 100}%`, background: '#0ea5e9' }} />
            </div>
            <div style={{ fontSize: 'clamp(9px,1.25cqw,12px)', color: '#475569' }}>
              <b>Gaussian noise ε:</b> {Math.round(noise * 100)}%
            </div>
            <div className="dx-bar-track">
              <div className="dx-bar-fill" style={{ width: `${noise * 100}%`, background: '#f43f5e' }} />
            </div>
          </div>
        </div>
        <div className="dx-foot">
          <label className="dx-slider-wrap">
            <span>Scrub t = {Math.round(noise * 1000)}</span>
            <input type="range" className="dx-slider" min="0" max="1000" value={Math.round(noise * 1000)} onChange={(e) => setTVal(+e.target.value)} />
          </label>
          <span className="dx-hint">Drag to inspect any noise timestep</span>
        </div>
      </div>
    )
  }

  if (slideIndex === 1) {
    const stages = [0, 250, 500, 750, 1000]
    const active = Math.min(4, Math.floor(progress * 5))
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Noise Schedule Timeline</div>
            <div className="dx-sub">Five snapshots of the Markov chain q(xₜ | xₜ₋₁)</div>
          </div>
          <span className="dx-badge">timeline</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, alignItems: 'center' }}>
          {stages.map((s, i) => (
            <div key={s} style={{ display: 'grid', gap: 5, textAlign: 'center', opacity: i <= active ? 1 : 0.45 }}>
              <div style={{ aspectRatio: '1.2', borderRadius: 8, overflow: 'hidden', border: i === active ? '2px solid #0f172a' : '1px solid #cbd5e1' }}>
                <NoiseCanvas noiseLevel={s / 1000} />
              </div>
              <span className="dx-mono" style={{ fontSize: 'clamp(8px,1.15cqw,11px)', fontWeight: 700 }}>t={s}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (slideIndex === 2) {
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">U-Net Predicts the Added Noise ε̂</div>
            <div className="dx-sub">Training loss simply minimizes ‖ε − ε̂θ(xₜ, t)‖²</div>
          </div>
          <span className="dx-badge dx-lime">architecture</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 205" className="dx-svg">
            <rect x="26" y="70" width="110" height="70" rx="10" fill="#1e293b" stroke="#f43f5e" strokeWidth="2" />
            <text x="81" y="102" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">Noisy xₜ</text>
            <text x="81" y="118" textAnchor="middle" fontSize="9.5" fill="#fda4af">+ timestep t</text>

            {/* U-Net Encoder / Bottleneck / Decoder */}
            <rect x="180" y="34" width="60" height="140" rx="8" fill="#334155" stroke="#60a5fa" />
            <rect x="260" y="62" width="54" height="112" rx="8" fill="#334155" stroke="#60a5fa" />
            <rect x="334" y="106" width="62" height="68" rx="8" fill="#c0f878" />
            <text x="365" y="144" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">U-Net</text>
            <rect x="416" y="62" width="54" height="112" rx="8" fill="#334155" stroke="#34d399" />
            <rect x="490" y="34" width="60" height="140" rx="8" fill="#334155" stroke="#34d399" />
            {/* Skip connections */}
            <path d="M 240 48 L 490 48" stroke="#c0f878" strokeWidth="1.8" strokeDasharray="4 4" className="dx-playhead-pulse" />
            <path d="M 314 78 L 416 78" stroke="#c0f878" strokeWidth="1.8" strokeDasharray="4 4" className="dx-playhead-pulse" />
            <text x="365" y="42" textAnchor="middle" fontSize="9" fill="#c0f878">skip connections</text>

            <rect x="576" y="70" width="98" height="70" rx="10" fill="#064e3b" stroke="#34d399" strokeWidth="2" />
            <text x="625" y="102" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#a7f3d0">Noise ε̂</text>
            <text x="625" y="118" textAnchor="middle" fontSize="9" fill="#6ee7b7">estimate</text>
          </svg>
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">CIFAR-10 FID Score & Sampling Steps</div>
          <div className="dx-sub">Lower FID is better — DDPM hit 3.17 with 1,000 sequential steps</div>
        </div>
        <span className="dx-badge dx-lime">3.17 FID</span>
      </div>
      <div className="dx-body" style={{ display: 'grid', gap: 12 }}>
        {[
          { label: 'NCSN (Song & Ermon)', val: 25.32, color: '#64748b' },
          { label: 'SNGAN', val: 21.7, color: '#64748b' },
          { label: 'StyleGAN2 + ADA', val: 2.92, color: '#38bdf8' },
          { label: 'DDPM (1,000 steps)', val: 3.17, color: '#c0f878' },
        ].map((b) => (
          <div key={b.label} style={{ display: 'grid', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px,1.3cqw,12px)' }}>
              <span>{b.label}</span>
              <strong className="dx-mono" style={{ color: b.color === '#c0f878' ? '#c0f878' : '#e2e8f0' }}>{b.val.toFixed(2)}</strong>
            </div>
            <div className="dx-bar-track">
              <div className="dx-bar-fill" style={{ width: `${Math.max(8, (b.val / 28) * 100)}%`, background: b.color }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─────────────────────────────── ViT ───────────────────────────────
function VitScene({ slideIndex, progress }) {
  const [patch, setPatch] = useState(5)
  const palette = [
    '#0ea5e9', '#38bdf8', '#7dd3fc', '#38bdf8',
    '#0284c7', '#fbbf24', '#fcd34d', '#0ea5e9',
    '#15803d', '#16a34a', '#22c55e', '#16a34a',
    '#14532d', '#166534', '#15803d', '#14532d',
  ]

  if (slideIndex === 0 || slideIndex === 2) {
    const showAttn = slideIndex === 2
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">{showAttn ? 'Patch-to-Patch Self-Attention' : 'Slice an Image into 16×16 Word Patches'}</div>
            <div className="dx-sub">{showAttn ? `Selected patch #${patch + 1} attends across the whole scene + [CLS]` : 'Every square patch becomes a single input token for the Transformer'}</div>
          </div>
          <span className="dx-badge dx-accent">patch #{patch + 1}</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: 18, alignItems: 'center' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, maxWidth: 190, margin: '0 auto', width: '100%' }}>
            {palette.map((col, i) => {
              const sel = i === patch
              const dist = Math.abs((i % 4) - (patch % 4)) + Math.abs(Math.floor(i / 4) - Math.floor(patch / 4))
              const weight = Math.max(0.15, 1 - dist * 0.22)
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPatch(i)}
                  style={{
                    aspectRatio: '1',
                    background: col,
                    borderRadius: 6,
                    border: sel ? '2.5px solid #0f172a' : showAttn ? `2px solid rgba(37,99,235,${weight})` : '1px solid rgba(255,255,255,0.6)',
                    opacity: showAttn && !sel ? 0.35 + weight * 0.65 : 1,
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 700,
                    textShadow: '0 1px 2px rgba(0,0,0,0.45)',
                    transform: sel ? 'scale(1.06)' : 'none',
                  }}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 'clamp(9px,1.25cqw,12px)', fontWeight: 700, color: '#0f172a' }}>
              Flattened token sequence
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <span className="dx-tok active" style={{ fontSize: 10 }}>[CLS]</span>
              {[0, 1, 2, 5, 6, 9, 10, 15].map((i) => (
                <button key={i} type="button" onClick={() => setPatch(i)} className={`dx-tok ${patch === i ? 'active' : ''}`} style={{ fontSize: 10, padding: '2px 6px' }}>
                  P{i + 1}
                </button>
              ))}
              <span style={{ fontSize: 11, color: '#64748b', alignSelf: 'center' }}>… P16</span>
            </div>
            <span className="dx-hint">Click any patch square to inspect it as a token</span>
          </div>
        </div>
      </div>
    )
  }

  if (slideIndex === 1) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Patch → Linear Projection → + Position</div>
            <div className="dx-sub">Pixel cubes flatten into vectors of size D with learned position codes</div>
          </div>
          <span className="dx-badge">embeddings</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 190" className="dx-svg">
            <rect x="30" y="54" width="90" height="90" rx="8" fill="#fbbf24" stroke="#d97706" strokeWidth="2" />
            <text x="75" y="102" textAnchor="middle" fontSize="11" fontWeight="700" fill="#78350f">16×16×3</text>
            <path d="M 122 99 L 178 99" stroke="#0f172a" strokeWidth="2" />
            <rect x="182" y="42" width="44" height="114" rx="6" fill="#3b82f6" />
            <text x="204" y="172" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e3a8a">flatten</text>
            <path d="M 228 99 L 288 99" stroke="#0f172a" strokeWidth="2" />
            <rect x="292" y="64" width="126" height="70" rx="10" fill="#0f172a" />
            <text x="355" y="103" textAnchor="middle" fontSize="12" fontWeight="700" fill="#c0f878">Linear E</text>
            <text x="450" y="106" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0f172a">+</text>
            <rect x="478" y="64" width="92" height="70" rx="10" fill="#ede9fe" stroke="#7c3aed" strokeWidth="2" />
            <text x="524" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5b21b6">Pos. Emb.</text>
            <text x="524" y="114" textAnchor="middle" fontSize="10" fill="#6d28d9">row / col</text>
            <path d="M 572 99 L 610 99" stroke="#0f172a" strokeWidth="2" />
            <rect x="612" y="54" width="60" height="90" rx="8" fill="#dbeafe" stroke="#2563eb" strokeWidth="2" />
            <text x="642" y="103" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e3a8a">z₀</text>
          </svg>
        </div>
      </div>
    )
  }

  if (slideIndex === 3) {
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">ImageNet Top-1 Accuracy by Pretraining Scale</div>
            <div className="dx-sub">ViT-H/14 pretrained on JFT-300M achieved 88.55% accuracy</div>
          </div>
          <span className="dx-badge dx-lime">Table 2</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gap: 11 }}>
          {[
            { label: 'ViT-B/16 (ImageNet-21k)', val: 84.0, color: '#38bdf8' },
            { label: 'BiT-L (ResNet, JFT-300M)', val: 87.54, color: '#94a3b8' },
            { label: 'ViT-L/16 (JFT-300M)', val: 87.76, color: '#60a5fa' },
            { label: 'ViT-H/14 (JFT-300M)', val: 88.55, color: '#c0f878' },
          ].map((b, i) => (
            <div key={b.label} style={{ display: 'grid', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px,1.25cqw,12px)' }}>
                <span>{b.label}</span>
                <strong className="dx-mono" style={{ color: i === 3 ? '#c0f878' : '#e2e8f0' }}>{b.val.toFixed(2)}%</strong>
              </div>
              <div className="dx-bar-track">
                <div className="dx-bar-fill" style={{ width: `${Math.max(12, ((b.val - 80) / 10) * 100)}%`, background: b.color }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">Data Size Crossover: CNN vs. ViT</div>
          <div className="dx-sub">CNNs win on small datasets; ViT pulls ahead once pretrained at scale</div>
        </div>
        <span className="dx-badge dx-lime">scaling</span>
      </div>
      <div className="dx-body">
        <svg viewBox="0 0 680 190" className="dx-svg">
          <line x1="60" y1="158" x2="640" y2="158" stroke="#334155" strokeWidth="2" />
          <line x1="60" y1="24" x2="60" y2="158" stroke="#334155" strokeWidth="2" />
          <text x="350" y="182" textAnchor="middle" fontSize="10" fill="#94a3b8">Pretraining Dataset Size (ImageNet-1k → 21k → JFT-300M)</text>
          {/* CNN curve */}
          <path d="M 90 92 Q 320 72 610 66" fill="none" stroke="#38bdf8" strokeWidth="3" />
          <text x="580" y="58" fontSize="10.5" fontWeight="700" fill="#38bdf8">ResNet / BiT</text>
          {/* ViT curve crossing above */}
          <path d="M 90 138 Q 300 94 610 34" fill="none" stroke="#c0f878" strokeWidth="3" />
          <text x="560" y="28" fontSize="10.5" fontWeight="700" fill="#c0f878">ViT-H/14 (88.55%)</text>
          {/* Animated crossover highlight */}
          <circle cx="315" cy="83" r={6 + Math.sin(progress * 8) * 2} fill="#f59e0b" />
          <text x="315" y="106" textAnchor="middle" fontSize="9.5" fill="#fcd34d">crossover (~100M images)</text>
        </svg>
      </div>
    </div>
  )
}

// ─────────────────────────────── BERT ───────────────────────────────
function BertScene({ slideIndex, progress }) {
  const [bidir, setBidir] = useState(true)
  const [nspMatch, setNspMatch] = useState(true)
  const [qaPick, setQaPick] = useState(0)
  const words = ['I', 'sat', 'by', 'the', 'bank', 'and', 'watched', 'the', 'river']

  if (slideIndex === 0) {
    const bankX = 335
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Bidirectional vs. Left-to-Right Context</div>
            <div className="dx-sub">The word “river” on the right disambiguates “bank”</div>
          </div>
          <span className="dx-badge dx-accent">{bidir ? 'bidirectional' : 'left-only'}</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 185" className="dx-svg">
            {/* Left context arcs */}
            {[80, 155, 230].map((x, i) => (
              <path key={i} d={`M ${x} 116 Q ${(x + bankX) / 2} ${68 - i * 10} ${bankX} 116`} fill="none" stroke="#64748b" strokeWidth="1.6" strokeDasharray="3 3" />
            ))}
            {/* Right context arcs (only when bidirectional!) */}
            {bidir && [435, 520, 608].map((x, i) => (
              <path key={i} d={`M ${x} 116 Q ${(x + bankX) / 2} ${52 - i * 8} ${bankX} 116`} fill="none" stroke="#059669" strokeWidth={i === 2 ? 3.2 : 1.6} />
            ))}
            {words.map((w, i) => {
              const x = 42 + i * 73
              const isBank = w === 'bank'
              const isRiver = w === 'river' && bidir
              return (
                <g key={w + i}>
                  <rect x={x - 30} y="114" width="60" height="32" rx="7" fill={isBank ? '#0f172a' : isRiver ? '#d1fae5' : '#fff'} stroke={isRiver ? '#059669' : '#cbd5e1'} strokeWidth={isBank || isRiver ? 2 : 1} />
                  <text x={x} y="134" textAnchor="middle" fontSize="11.5" fontWeight={isBank || isRiver ? 700 : 500} fill={isBank ? '#fff' : isRiver ? '#065f46' : '#334155'}>{w}</text>
                </g>
              )
            })}
            <text x="350" y="172" textAnchor="middle" fontSize="11" fontWeight="700" fill={bidir ? '#059669' : '#d97706'}>
              {bidir ? 'Meaning: riverbank (shore of a river)' : 'Ambiguous: riverbank or financial bank?'}
            </text>
          </svg>
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Toggle direction to compare GPT-style vs BERT-style masking</span>
          <div className="dx-controls">
            <button type="button" className="dx-btn" aria-pressed={!bidir} onClick={() => setBidir(false)}>Left-only</button>
            <button type="button" className="dx-btn" aria-pressed={bidir} onClick={() => setBidir(true)}>Bidirectional</button>
          </div>
        </div>
      </div>
    )
  }

  if (slideIndex === 1) {
    const cands = [
      { word: 'riverbank', score: '0.62', ok: true, delta: '+0.37' },
      { word: 'shore', score: '0.21', ok: true, delta: '-0.04' },
      { word: 'stream', score: '0.13', ok: false, delta: '-0.12' },
      { word: 'money', score: '0.04', ok: false, delta: '-0.21' },
    ]
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">Masked Language Model: “I sat by the <span style={{ color: '#c0f878' }}>[MASK]</span> near the river”</div>
            <div className="dx-sub">Predicting hidden tokens using both left & right context</div>
          </div>
          <span className="dx-badge dx-lime">MLM</span>
        </div>
        <div className="dx-body">
          <div className="dx-matrix">
            <div className="dx-matrix-row dx-matrix-head">
              <span>Candidate word</span>
              <span style={{ textAlign: 'center' }}>prob</span>
              <span style={{ textAlign: 'center' }}>fit</span>
              <span style={{ textAlign: 'right' }}>vs. avg</span>
            </div>
            {cands.map((c, i) => (
              <div key={c.word} className={`dx-matrix-row ${c.ok ? 'ok' : 'bad'} ${Math.floor(progress * 4) === i ? 'selected' : ''}`}>
                <span className="dx-mono" style={{ fontWeight: 700 }}>{c.word}</span>
                <span style={{ textAlign: 'center' }}><span className="dx-pill-val dx-mono">{c.score}</span></span>
                <span style={{ textAlign: 'center', fontWeight: 700, color: c.ok ? '#6ee7b7' : '#fca5a5' }}>{c.ok ? '✓' : '×'}</span>
                <span className="dx-mono" style={{ textAlign: 'right', color: c.delta.startsWith('+') ? '#6ee7b7' : '#fca5a5' }}>{c.delta}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const qaExamples = [
    { q: 'Where did the robot place the cup?', span: 'on the wooden table', tokens: ['The', 'robot', 'placed', 'the', 'cup', 'on', 'the', 'wooden', 'table', '.'], start: 5, end: 8 },
    { q: 'Which object was lifted?', span: 'the cup', tokens: ['The', 'robot', 'placed', 'the', 'cup', 'on', 'the', 'wooden', 'table', '.'], start: 3, end: 4 },
  ]
  const qa = qaExamples[qaPick]

  if (slideIndex === 3) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Reuse the Encoder: Question Answering Span</div>
            <div className="dx-sub">BERT predicts start & end token positions directly in the paragraph</div>
          </div>
          <span className="dx-badge dx-accent">fine-tuned QA</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gap: 12 }}>
          <div style={{ fontSize: 'clamp(9.5px,1.4cqw,13px)', fontWeight: 700, color: '#0f172a', textAlign: 'center' }}>
            Q: “{qa.q}”
          </div>
          <div className="dx-tokens">
            {qa.tokens.map((tok, i) => {
              const inSpan = i >= qa.start && i <= qa.end
              const edge = i === qa.start || i === qa.end
              return (
                <span key={i} className={`dx-tok ${edge ? 'active' : inSpan ? 'target' : ''}`}>
                  {tok}
                </span>
              )
            })}
          </div>
          <div style={{ textAlign: 'center', fontSize: 'clamp(8.5px,1.2cqw,11.5px)', color: '#15803d', fontWeight: 700 }}>
            Extracted Answer: “{qa.span}”
          </div>
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Switch questions to see start/end span logits move</span>
          <div className="dx-controls">
            <button type="button" className="dx-btn" aria-pressed={qaPick === 0} onClick={() => setQaPick(0)}>Where?</button>
            <button type="button" className="dx-btn" aria-pressed={qaPick === 1} onClick={() => setQaPick(1)}>Which?</button>
          </div>
        </div>
      </div>
    )
  }

  if (slideIndex === 4) {
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">GLUE Benchmark Transfer Score</div>
            <div className="dx-sub">One expensive pretraining run reused across many downstream tasks</div>
          </div>
          <span className="dx-badge dx-lime">80.5 GLUE</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gap: 11 }}>
          {[
            { label: 'BiLSTM + ELMo', val: 71.0, color: '#64748b' },
            { label: 'OpenAI GPT', val: 75.1, color: '#38bdf8' },
            { label: 'BERT-Base', val: 79.6, color: '#60a5fa' },
            { label: 'BERT-Large', val: 80.5, color: '#c0f878' },
          ].map((b, i) => (
            <div key={b.label} style={{ display: 'grid', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px,1.25cqw,12px)' }}>
                <span>{b.label}</span>
                <strong className="dx-mono" style={{ color: i === 3 ? '#c0f878' : '#e2e8f0' }}>{b.val.toFixed(1)}</strong>
              </div>
              <div className="dx-bar-track">
                <div className="dx-bar-fill" style={{ width: `${Math.max(14, ((b.val - 65) / 18) * 100)}%`, background: b.color }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-light">
      <div className="dx-head">
        <div>
          <div className="dx-title">Next Sentence Prediction (NSP)</div>
          <div className="dx-sub">[CLS] Sentence A [SEP] Sentence B [SEP]</div>
        </div>
        <span className="dx-badge dx-accent">{nspMatch ? 'IsNext: YES' : 'NotNext: NO'}</span>
      </div>
      <div className="dx-body" style={{ display: 'grid', gap: 12 }}>
        <div className="dx-tokens">
          <span className="dx-tok active">[CLS]</span>
          <span className="dx-tok">The robot grabbed the cup.</span>
          <span className="dx-tok active">[SEP]</span>
          <span className="dx-tok target">{nspMatch ? 'Then it poured the tea.' : 'Penguins live in Antarctica.'}</span>
          <span className="dx-tok active">[SEP]</span>
        </div>
        <div style={{ textAlign: 'center' }}>
          <button type="button" className="dx-btn active" onClick={() => setNspMatch(!nspMatch)}>
            Swap Sentence B
          </button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────── RT-1 Robotics (ORA & Kinvas inspired!) ───────────────────────────────
function RobotScene({ slideIndex, progress }) {
  const [step, setStep] = useState(null)
  const [novelBg, setNovelBg] = useState(false)
  const t = step !== null ? step / 100 : progress
  // Arm gripper moves smoothly toward red cup
  const armX = 54 + t * 44
  const armY = 50 + Math.sin(t * Math.PI) * 8

  if (slideIndex === 0 || slideIndex === 3) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">“Pick up the cup” → Closed-Loop Vision + Action</div>
            <div className="dx-sub">RT-1 maps camera frames directly to discrete motion & gripper tokens</div>
          </div>
          <span className="dx-badge dx-accent">predicts action bins</span>
        </div>
        <div className="dx-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 0.75fr', gap: 12, width: '100%', height: '100%', minHeight: 0 }}>
            {/* Top-down / isometric workspace inspired by ORA & Kinvas */}
            <svg viewBox="0 0 380 210" style={{ width: '100%', height: '100%', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f1f5f9' }}>
              <rect x="24" y="34" width="332" height="142" rx="8" fill={novelBg ? '#cbd5e1' : '#dcc39e'} stroke="#94a3b8" />
              {/* Blocks / cup */}
              <rect x="64" y="64" width="34" height="34" rx="4" fill="#16a34a" />
              <circle cx={t > 0.72 ? 200 + (t - 0.72) * 80 : 185} cy="112" r="15" fill="#ea580c" stroke="#7c2d12" strokeWidth="2" />
              <rect x="260" y="56" width="34" height="34" rx="4" fill="#3b82f6" />
              {/* Robot gripper arm from right side */}
              <line x1="360" y1={105} x2={armX * 2.5 + 45} y2={armY * 2.1} stroke="#334155" strokeWidth="14" strokeLinecap="round" />
              <rect x={armX * 2.5 + 32} y={armY * 2.1 - 16} width="20" height="32" rx="4" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
              {/* Action command token strip */}
              {Array.from({ length: 8 }, (_, i) => (
                <rect key={i} x={30 + i * 18} y="186" width="12" height="12" rx="3" fill={i / 8 <= t ? '#e11d48' : '#cbd5e1'} />
              ))}
              <text x="180" y="196" fontSize="9.5" fontWeight="600" fill="#475569">predicts joint / gripper commands</text>
            </svg>
            {/* Dual camera views inspired by Kinvas */}
            <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: 8, minHeight: 0 }}>
              <div style={{ position: 'relative', borderRadius: 8, border: '1.5px solid #60a5fa', background: novelBg ? '#e2e8f0' : '#ead4b3', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ position: 'absolute', top: 4, left: 6, fontSize: 9, fontWeight: 700, background: 'rgba(255,255,255,0.85)', padding: '1px 5px', borderRadius: 4 }}>External</span>
                <div style={{ width: 16, height: 16, borderRadius: '50%', background: '#ea580c', transform: `translate(${(t - 0.5) * 18}px, 6px)` }} />
              </div>
              <div style={{ position: 'relative', borderRadius: 8, border: '1.5px solid #a78bfa', background: novelBg ? '#e2e8f0' : '#ead4b3', overflow: 'hidden', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                <span style={{ position: 'absolute', top: 4, left: 6, fontSize: 9, fontWeight: 700, background: 'rgba(255,255,255,0.85)', padding: '1px 5px', borderRadius: 4 }}>Wrist</span>
                <div style={{ width: 18 + t * 18, height: 18 + t * 18, borderRadius: '50%', background: '#ea580c', marginBottom: 12 }} />
                <div style={{ position: 'absolute', bottom: 0, width: '65%', height: 14, background: '#334155', borderRadius: '6px 6px 0 0' }} />
              </div>
            </div>
          </div>
        </div>
        <div className="dx-foot">
          <label className="dx-slider-wrap">
            <span>Control step</span>
            <input type="range" className="dx-slider" min="0" max="100" value={Math.round(t * 100)} onChange={(e) => setStep(+e.target.value)} />
          </label>
          <button type="button" className="dx-btn" aria-pressed={novelBg} onClick={() => setNovelBg(!novelBg)}>
            {novelBg ? 'Novel background (59%)' : 'Seen setting (97%)'}
          </button>
        </div>
      </div>
    )
  }

  if (slideIndex === 1) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Fleet Data Scale: 130,000 Demonstrations</div>
            <div className="dx-sub">13 mobile manipulators learning 700+ everyday kitchen tasks</div>
          </div>
          <span className="dx-badge dx-accent">130k demos</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, textAlign: 'center' }}>
          {[
            { num: '13', label: 'Robots', sub: 'collecting in parallel', color: '#2563eb' },
            { num: '700+', label: 'Skills', sub: 'pick, place, open, pour', color: '#7c3aed' },
            { num: '130k', label: 'Episodes', sub: '17 months of real data', color: '#16a34a' },
          ].map((stat) => (
            <div key={stat.label} style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 12, padding: '14px 8px', display: 'grid', gap: 3 }}>
              <strong className="dx-mono" style={{ fontSize: 'clamp(16px,3.2cqw,30px)', color: stat.color }}>{stat.num}</strong>
              <b style={{ fontSize: 'clamp(10px,1.4cqw,13px)', color: '#0f172a' }}>{stat.label}</b>
              <span style={{ fontSize: 'clamp(8px,1.05cqw,10.5px)', color: '#64748b' }}>{stat.sub}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (slideIndex === 2) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">TokenLearner: 6 Frames → 48 Visual Tokens</div>
            <div className="dx-sub">Compresses raw video so the Transformer runs in real time (3 Hz)</div>
          </div>
          <span className="dx-badge">compression</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 680 185" className="dx-svg">
            {Array.from({ length: 6 }, (_, i) => (
              <rect key={i} x={24 + i * 24} y={56 - i * 4} width="66" height="86" rx="7" fill="#dbeafe" stroke="#2563eb" strokeWidth="1.5" />
            ))}
            <text x="115" y="164" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e3a8a">6 camera frames</text>
            <path d="M 222 92 L 288 92" stroke="#0f172a" strokeWidth="2.2" strokeDasharray="4 4" className="dx-playhead-pulse" />
            <rect x="292" y="54" width="136" height="76" rx="12" fill="#0f172a" />
            <text x="360" y="88" textAnchor="middle" fontSize="12" fontWeight="700" fill="#c0f878">TokenLearner</text>
            <text x="360" y="108" textAnchor="middle" fontSize="9.5" fill="#94a3b8">8 tokens × 6 frames</text>
            <path d="M 428 92 L 484 92" stroke="#0f172a" strokeWidth="2.2" />
            <rect x="488" y="48" width="168" height="88" rx="10" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.8" />
            {Array.from({ length: 24 }, (_, i) => (
              <rect key={i} x={502 + (i % 6) * 24} y={62 + Math.floor(i / 6) * 16} width="16" height="10" rx="2.5" fill={i / 24 <= progress ? '#16a34a' : '#86efac'} />
            ))}
            <text x="572" y="156" textAnchor="middle" fontSize="10" fontWeight="700" fill="#15803d">48 visual tokens</text>
          </svg>
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">Generalization Drop on Novel Backgrounds</div>
          <div className="dx-sub">Action performance depends strongly on visual distribution</div>
        </div>
        <span className="dx-badge dx-lime">RT-1</span>
      </div>
      <div className="dx-body" style={{ display: 'grid', gap: 12 }}>
        {[
          { label: 'Seen tasks (familiar kitchen)', val: 97, color: '#c0f878' },
          { label: 'Unseen task combinations', val: 76, color: '#38bdf8' },
          { label: 'Changed background / distractor', val: 59, color: '#fb923c' },
        ].map((b) => (
          <div key={b.label} style={{ display: 'grid', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px,1.3cqw,12px)' }}>
              <span>{b.label}</span>
              <strong className="dx-mono" style={{ color: b.color }}>{b.val}%</strong>
            </div>
            <div className="dx-bar-track">
              <div className="dx-bar-fill" style={{ width: `${b.val}%`, background: b.color }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─────────────────────────────── RAG (LLaDA timeline inspired!) ───────────────────────────────
function RagScene({ slideIndex, progress }) {
  const [seqMode, setSeqMode] = useState('token')
  const [ragQ, setRagQ] = useState(0)
  const [verifyMode, setVerifyMode] = useState('grounded')
  const scanX = 120 + ((progress * 1.1) % 1) * 530

  if (slideIndex === 0 || slideIndex === 3) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">{slideIndex === 0 ? 'Closed-Book vs. Open-Book RAG' : 'RAG-Sequence vs. RAG-Token'}</div>
            <div className="dx-sub">
              {seqMode === 'seq' ? 'One document guides the entire answer' : 'Generator can switch retrieved passages per word'}
            </div>
          </div>
          <span className="dx-badge dx-accent">timeline</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 200" className="dx-svg">
            <line x1="115" y1="62" x2="665" y2="62" stroke="#e2e8f0" strokeWidth="1.5" />
            <line x1="115" y1="142" x2="665" y2="142" stroke="#e2e8f0" strokeWidth="1.5" />
            <text x="16" y="66" fontSize="12" fontWeight="700" fill="#475569">Retriever</text>
            <rect x="130" y="42" width="140" height="40" rx="8" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.5" />
            <text x="200" y="66" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#5b21b6">looking up docs…</text>
            {seqMode === 'token' && (
              <>
                <rect x="330" y="42" width="120" height="40" rx="8" fill="#dbeafe" stroke="#2563eb" strokeWidth="1.5" />
                <text x="390" y="66" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1e40af">Doc B swap</text>
              </>
            )}
            <text x="16" y="146" fontSize="12" fontWeight="700" fill="#0284c7">Generator</text>
            {['The', 'capital', 'is', 'Paris,', 'founded', 'in…'].map((w, i) => (
              <g key={w}>
                <rect x={225 + i * 70} y="122" width="60" height="40" rx="7" fill={seqMode === 'token' && i >= 3 ? '#dbeafe' : '#e0f2fe'} stroke="#0284c7" />
                <text x={255 + i * 70} y="146" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#0c4a6e">{w}</text>
              </g>
            ))}
            <line x1={scanX} y1="18" x2={scanX} y2="184" stroke="#0f172a" strokeWidth="2" />
          </svg>
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Switch modes to compare passage grounding</span>
          <div className="dx-controls">
            <button type="button" className="dx-btn" aria-pressed={seqMode === 'seq'} onClick={() => setSeqMode('seq')}>RAG-Sequence</button>
            <button type="button" className="dx-btn" aria-pressed={seqMode === 'token'} onClick={() => setSeqMode('token')}>RAG-Token</button>
          </div>
        </div>
      </div>
    )
  }

  const ragQueries = [
    { label: 'Capital of France', q: [280, 74], hits: [0, 1] },
    { label: 'Solar System', q: [490, 128], hits: [2, 3] },
  ]
  const docs = [
    { x: 250, y: 60, name: 'Paris' },
    { x: 318, y: 92, name: 'France' },
    { x: 465, y: 112, name: 'Mars' },
    { x: 528, y: 140, name: 'Jupiter' },
    { x: 115, y: 140, name: 'Violin' },
    { x: 585, y: 46, name: 'SQL' },
  ]

  if (slideIndex === 1) {
    const rq = ragQueries[ragQ]
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Dense Vector Index Scatter Map</div>
            <div className="dx-sub">Questions and Wikipedia passages share the same embedding space</div>
          </div>
          <span className="dx-badge dx-accent">nearest neighbors</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 680 185" className="dx-svg">
            <rect x="30" y="14" width="620" height="158" rx="12" fill="#f1f5f9" stroke="#cbd5e1" />
            {rq.hits.map((idx) => (
              <line key={idx} x1={rq.q[0]} y1={rq.q[1]} x2={docs[idx].x} y2={docs[idx].y} stroke="#2563eb" strokeWidth="2.2" strokeDasharray="4 4" className="dx-playhead-pulse" />
            ))}
            {docs.map((d, i) => {
              const hit = rq.hits.includes(i)
              return (
                <g key={d.name}>
                  <circle cx={d.x} cy={d.y} r={hit ? 10 : 7} fill={hit ? '#2563eb' : '#94a3b8'} />
                  <text x={d.x} y={d.y - 13} textAnchor="middle" fontSize="9.5" fontWeight={hit ? 700 : 500} fill={hit ? '#1e3a8a' : '#475569'}>{d.name}</text>
                </g>
              )
            })}
            <circle cx={rq.q[0]} cy={rq.q[1]} r="9" fill="#e11d48" stroke="#fff" strokeWidth="2.5" />
            <text x={rq.q[0]} y={rq.q[1] + 22} textAnchor="middle" fontSize="10" fontWeight="700" fill="#be123c">Query</text>
          </svg>
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Switch queries to see nearest neighbor passages</span>
          <div className="dx-controls">
            {ragQueries.map((q, i) => (
              <button key={q.label} type="button" className="dx-btn" aria-pressed={ragQ === i} onClick={() => setRagQ(i)}>{q.label}</button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (slideIndex === 4) {
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">Verify the Evidence, Not Just the Fluency</div>
            <div className="dx-sub">Models can still fall back on memorized facts—always check cited passages</div>
          </div>
          <span className="dx-badge dx-lime">{verifyMode === 'grounded' ? 'verified' : 'unverified'}</span>
        </div>
        <div className="dx-body">
          <div className="dx-matrix">
            <div className={`dx-matrix-row ${verifyMode === 'grounded' ? 'ok' : 'bad'}`}>
              <span>Claim: “{verifyMode === 'grounded' ? 'Paris is France’s capital (Wikipedia p. 1)' : 'Model recalls date from stale pretraining memory'}”</span>
              <span style={{ textAlign: 'center' }}><span className="dx-pill-val dx-mono">{verifyMode === 'grounded' ? '0.94' : '—'}</span></span>
              <span style={{ textAlign: 'center', fontWeight: 700, color: verifyMode === 'grounded' ? '#6ee7b7' : '#fca5a5' }}>{verifyMode === 'grounded' ? '✓' : '×'}</span>
              <span className="dx-mono" style={{ textAlign: 'right' }}>{verifyMode === 'grounded' ? 'cited' : 'no ref'}</span>
            </div>
          </div>
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Toggle to compare cited vs. memory-only outputs</span>
          <div className="dx-controls">
            <button type="button" className="dx-btn" aria-pressed={verifyMode === 'grounded'} onClick={() => setVerifyMode('grounded')}>Grounded</button>
            <button type="button" className="dx-btn" aria-pressed={verifyMode === 'memory'} onClick={() => setVerifyMode('memory')}>Memory-only</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">Dense Retrieval → Grounded Generation</div>
          <div className="dx-sub">Matching query embeddings against indexed Wikipedia passages</div>
        </div>
        <span className="dx-badge dx-lime">top-k search</span>
      </div>
      <div className="dx-body">
        <svg viewBox="0 0 680 185" className="dx-svg">
          <rect x="24" y="64" width="136" height="58" rx="10" fill="#1e293b" stroke="#c0f878" strokeWidth="2" />
          <text x="92" y="96" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#fff">User Query</text>
          <path d="M 160 93 L 240 50" stroke="#c0f878" strokeWidth="2" />
          <path d="M 160 93 L 240 93" stroke="#c0f878" strokeWidth="2" />
          <path d="M 160 93 L 240 136" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
          {[
            { y: 26, label: 'Passage #1 (0.91)', hot: true },
            { y: 69, label: 'Passage #2 (0.84)', hot: true },
            { y: 112, label: 'Passage #3 (0.31)', hot: false },
          ].map((p) => (
            <g key={p.label}>
              <rect x="242" y={p.y} width="190" height="36" rx="7" fill={p.hot ? '#064e3b' : '#1e293b'} stroke={p.hot ? '#34d399' : '#334155'} />
              <text x="337" y={p.y + 22} textAnchor="middle" fontSize="10.5" fontWeight="600" fill={p.hot ? '#a7f3d0' : '#94a3b8'}>{p.label}</text>
            </g>
          ))}
          <path d="M 432 44 L 502 88" stroke="#34d399" strokeWidth="2" />
          <path d="M 432 87 L 502 93" stroke="#34d399" strokeWidth="2" />
          <rect x="504" y="54" width="150" height="78" rx="12" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
          <text x="579" y="88" textAnchor="middle" fontSize="12" fontWeight="700" fill="#7dd3fc">Answer</text>
          <text x="579" y="108" textAnchor="middle" fontSize="9.5" fill="#94a3b8">always verify sources</text>
        </svg>
      </div>
    </div>
  )
}

// ─────────────────────────────── ResNet ───────────────────────────────
function ResnetScene({ slideIndex, progress }) {
  const [skipOn, setSkipOn] = useState(true)
  const [fx, setFx] = useState(0)
  const [depthIdx, setDepthIdx] = useState(2)

  if (slideIndex === 1 || slideIndex === 2) {
    return (
      <div className="dx-card dx-light">
        <div className="dx-head">
          <div>
            <div className="dx-title">Residual Block: Output = F(x) + x</div>
            <div className="dx-sub">When the optimal correction is zero, F(x) = 0 passes x through unchanged</div>
          </div>
          <span className="dx-badge dx-accent">{skipOn ? 'skip shortcut ON' : 'plain block'}</span>
        </div>
        <div className="dx-body">
          <svg viewBox="0 0 700 205" className="dx-svg">
            <rect x="28" y="82" width="84" height="44" rx="8" fill="#0f172a" />
            <text x="70" y="108" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">x = 1.0</text>
            <line x1="112" y1="104" x2="210" y2="104" stroke="#0f172a" strokeWidth="2" />
            <rect x="212" y="72" width="166" height="64" rx="10" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
            <text x="295" y="100" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0369a1">Weight Layers F(x)</text>
            <text x="295" y="118" textAnchor="middle" fontSize="10" fill="#0284c7">F(x) = {(fx / 100).toFixed(2)}</text>
            <line x1="378" y1="104" x2="462" y2="104" stroke="#0f172a" strokeWidth="2" />

            {/* Identity skip connection arc */}
            {skipOn && (
              <g>
                <path d="M 156 104 Q 156 26 295 26 Q 486 26 486 84" fill="none" stroke="#16a34a" strokeWidth="3" strokeDasharray="6 4" className="dx-playhead-pulse" />
                <text x="295" y="18" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#15803d">identity shortcut (x)</text>
              </g>
            )}
            <circle cx="486" cy="104" r="22" fill={skipOn ? '#dcfce7' : '#f1f5f9'} stroke={skipOn ? '#16a34a' : '#94a3b8'} strokeWidth="2" />
            <text x="486" y="110" textAnchor="middle" fontSize="18" fontWeight="700" fill="#0f172a">+</text>
            <line x1="508" y1="104" x2="554" y2="104" stroke="#0f172a" strokeWidth="2" />
            <rect x="556" y="80" width="116" height="48" rx="8" fill="#0f172a" />
            <text x="614" y="108" textAnchor="middle" fontSize="12" fontWeight="700" fill="#c0f878">
              out = {((skipOn ? 1 : 0) + fx / 100).toFixed(2)}
            </text>
          </svg>
        </div>
        <div className="dx-foot">
          <label className="dx-slider-wrap">
            <span>Correction F(x) = {(fx / 100).toFixed(2)}</span>
            <input type="range" className="dx-slider" min="-50" max="50" value={fx} onChange={(e) => setFx(+e.target.value)} />
          </label>
          <button type="button" className="dx-btn" aria-pressed={skipOn} onClick={() => setSkipOn(!skipOn)}>
            {skipOn ? 'Skip ON' : 'Skip OFF'}
          </button>
        </div>
      </div>
    )
  }

  const depths = [
    { name: 'ResNet-50', err: 5.25, layers: 50 },
    { name: 'ResNet-101', err: 4.60, layers: 101 },
    { name: 'ResNet-152', err: 4.49, layers: 152 },
  ]

  if (slideIndex === 3) {
    return (
      <div className="dx-card dx-dark">
        <div className="dx-head">
          <div>
            <div className="dx-title">Scaling Depth: 50 → 101 → 152 Layers</div>
            <div className="dx-sub">ImageNet Top-5 validation error (lower is better)</div>
          </div>
          <span className="dx-badge dx-lime">{depths[depthIdx].name}</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gap: 12 }}>
          {depths.map((d, i) => (
            <button key={d.name} type="button" onClick={() => setDepthIdx(i)} style={{ display: 'grid', gap: 4, textAlign: 'left', padding: 0, width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px,1.25cqw,12px)' }}>
                <span style={{ color: i === depthIdx ? '#fff' : '#94a3b8' }}>{d.name} ({d.layers} layers)</span>
                <strong className="dx-mono" style={{ color: i === depthIdx ? '#c0f878' : '#7dd3fc' }}>{d.err.toFixed(2)}% error</strong>
              </div>
              <div className="dx-bar-track">
                <div className="dx-bar-fill" style={{ width: `${(d.err / 6.5) * 100}%`, background: i === depthIdx ? '#c0f878' : '#38bdf8' }} />
              </div>
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="dx-card dx-dark">
      <div className="dx-head">
        <div>
          <div className="dx-title">{slideIndex === 4 ? 'Always Check a Separate Test Set' : 'Degradation Problem: Deeper ≠ Better'}</div>
          <div className="dx-sub">{slideIndex === 4 ? 'Even residual nets can overfit smaller datasets if pushed too deep' : 'Plain deep nets struggle to optimize; skip paths fix training error'}</div>
        </div>
        <span className="dx-badge dx-lime">ImageNet</span>
      </div>
      <div className="dx-body">
        <svg viewBox="0 0 680 185" className="dx-svg">
          <line x1="60" y1="154" x2="640" y2="154" stroke="#334155" strokeWidth="2" />
          <line x1="60" y1="26" x2="60" y2="154" stroke="#334155" strokeWidth="2" />
          <text x="350" y="176" textAnchor="middle" fontSize="10" fill="#94a3b8">Training Iterations</text>
          <path d="M 80 38 Q 210 92 610 100" fill="none" stroke="#f87171" strokeWidth="2.8" />
          <text x="580" y="92" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#fca5a5">56-layer plain (higher error)</text>
          <path d="M 80 42 Q 220 112 610 132" fill="none" stroke="#c0f878" strokeWidth="2.8" />
          <text x="580" y="146" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#c0f878">56-layer ResNet (lower error)</text>
          <circle cx={80 + progress * 530} cy={42 + Math.min(1, progress * 1.4) * 90} r="5" fill="#c0f878" />
        </svg>
      </div>
    </div>
  )
}

export function CuratedScene({ paperId, slideIndex, progress }) {
  switch (paperId) {
    case 'nerf':
      return <NerfScene slideIndex={slideIndex} progress={progress} />
    case 'diffusion':
      return <DiffusionScene slideIndex={slideIndex} progress={progress} />
    case 'vit':
      return <VitScene slideIndex={slideIndex} progress={progress} />
    case 'bert':
      return <BertScene slideIndex={slideIndex} progress={progress} />
    case 'robot':
      return <RobotScene slideIndex={slideIndex} progress={progress} />
    case 'rag':
      return <RagScene slideIndex={slideIndex} progress={progress} />
    case 'resnet':
      return <ResnetScene slideIndex={slideIndex} progress={progress} />
    default:
      return null
  }
}

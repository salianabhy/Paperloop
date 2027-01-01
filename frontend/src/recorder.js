// Self-contained browser reel recorder (.webm) with subtle Paperloop watermark.
// Renders clean 1280×720 animated slides directly onto an offscreen canvas — zero permissions needed!

export async function exportReelWebm(paper, onProgress, options = {}) {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser. Try Chrome or Edge.')
  }
  const slides = (paper.slides || []).slice(0, 12)
  if (!slides.length) throw new Error('No explainer slides available to export.')

  const W = 1280
  const H = 720
  const FPS = 30
  const SEC_PER_SLIDE = slides.length > 6 ? 2.4 : 2.8
  const totalSec = slides.length * SEC_PER_SLIDE

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  const canvasStream = canvas.captureStream(FPS)
  let audioCtx = null
  let playChime = null
  let ttsBuffers = []
  let voiceGain = null
  const tracks = [...canvasStream.getVideoTracks()]

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (AudioCtx) {
      audioCtx = new AudioCtx()
      const dest = audioCtx.createMediaStreamDestination()
      const master = audioCtx.createGain()
      master.gain.value = options.ttsFetcher ? 0.06 : 0.14
      master.connect(dest)

      voiceGain = audioCtx.createGain()
      voiceGain.gain.value = 0.95
      voiceGain.connect(dest)

      if (typeof options.ttsFetcher === 'function') {
        ttsBuffers = await Promise.all(
          slides.map(async (s, idx) => {
            try {
              const ab = await options.ttsFetcher(s, idx)
              return ab ? await audioCtx.decodeAudioData(ab.slice(0)) : null
            } catch {
              return null
            }
          }),
        )
      }

      // Gentle ambient chord pad so exported WebM has a clean audio track
      const padFreqs = [220, 277.18, 329.63]
      padFreqs.forEach((freq) => {
        const osc = audioCtx.createOscillator()
        const g = audioCtx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq
        g.gain.value = 0.08
        osc.connect(g)
        g.connect(master)
        osc.start()
      })

      playChime = (idx) => {
        if (!audioCtx || audioCtx.state === 'closed') return
        const now = audioCtx.currentTime
        const notes = [440, 493.88, 523.25, 587.33, 659.25]
        const freq = notes[idx % notes.length]
        const osc = audioCtx.createOscillator()
        const g = audioCtx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(freq, now)
        g.gain.setValueAtTime(0.001, now)
        g.gain.exponentialRampToValueAtTime(0.28, now + 0.04)
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
        osc.connect(g)
        g.connect(master)
        osc.start(now)
        osc.stop(now + 0.48)
      }

      tracks.push(...dest.stream.getAudioTracks())
    }
  } catch {
    // Fallback to video-only stream if AudioContext is unavailable
  }

  const stream = new MediaStream(tracks)
  const hasAudio = tracks.length > 1
  const mimeCandidates = hasAudio
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/webm;codecs=vp9', 'video/webm']
  const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm'
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 3_200_000,
    ...(hasAudio ? { audioBitsPerSecond: 96_000 } : {}),
  })
  const chunks = []
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data)
  }

  const wrapText = (text, x, y, maxW, lineH, maxLines = 3) => {
    const words = String(text || '').split(/\s+/)
    let line = ''
    let lines = 0
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i]
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y + lines * lineH)
        line = words[i]
        lines++
        if (lines >= maxLines) return
      } else {
        line = test
      }
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH)
  }

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  const drawFrame = (elapsed) => {
    const sIdx = Math.min(slides.length - 1, Math.floor(elapsed / SEC_PER_SLIDE))
    const localT = (elapsed - sIdx * SEC_PER_SLIDE) / SEC_PER_SLIDE
    const slide = slides[sIdx]
    const isDark = slide?.scene?.type === 'matrix' || slide?.scene?.type === 'bars' || sIdx === 2

    // Backdrop gradient
    const bg = ctx.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, '#0a0b10')
    bg.addColorStop(1, '#181c28')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // Subtle decorative dot grid
    ctx.fillStyle = 'rgba(192,248,120,0.08)'
    for (let gx = 40; gx < W; gx += 48) {
      for (let gy = 40; gy < H; gy += 48) {
        ctx.fillRect(gx, gy, 2, 2)
      }
    }

    // Top bar: brand & slide counter
    ctx.fillStyle = '#c0f878'
    ctx.font = '700 26px Inter, system-ui, sans-serif'
    ctx.fillText('Paperloop', 56, 62)

    ctx.fillStyle = 'rgba(248,250,252,0.75)'
    ctx.font = '600 18px Inter, system-ui, sans-serif'
    ctx.fillText(paper.short || paper.title.slice(0, 40), 200, 61)

    ctx.fillStyle = 'rgba(255,255,255,0.14)'
    roundRect(W - 156, 36, 100, 36, 18)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = '700 16px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`0${sIdx + 1} / 0${slides.length}`, W - 106, 60)
    ctx.textAlign = 'left'

    // Main floating diagram card
    const cardX = 76
    const cardY = 104
    const cardW = W - 152
    const cardH = 420
    ctx.fillStyle = isDark ? '#0d1016' : '#f8fafc'
    roundRect(cardX, cardY, cardW, cardH, 24)
    ctx.fill()
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.28)' : 'rgba(15,23,42,0.08)'
    ctx.lineWidth = 2
    ctx.stroke()

    // Slide heading inside card
    ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a'
    ctx.font = '800 36px Inter, system-ui, sans-serif'
    ctx.fillText(slide.heading.slice(0, 46), cardX + 44, cardY + 68)

    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b'
    ctx.font = '500 20px Inter, system-ui, sans-serif'
    ctx.fillText(paper.title.slice(0, 68), cardX + 44, cardY + 102)

    // Animated flow nodes
    const items = (slide.diagram || []).slice(0, 3)
    const count = Math.max(1, items.length)
    const gap = 58
    const boxW = Math.min(280, (cardW - 120 - gap * (count - 1)) / count)
    const startX = cardX + (cardW - (boxW * count + gap * (count - 1))) / 2
    const boxY = cardY + 186

    items.forEach((label, i) => {
      const reveal = Math.min(1, Math.max(0, (localT - i * 0.18) * 3.5))
      const lift = (1 - reveal) * 20
      const bx = startX + i * (boxW + gap)
      const active = Math.floor(localT * count) === i

      // Connector arrow
      if (i > 0) {
        const ax1 = bx - gap + 12
        const ax2 = bx - 12
        ctx.strokeStyle = isDark ? '#c0f878' : '#2563eb'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(ax1, boxY + 52)
        ctx.lineTo(ax2, boxY + 52)
        ctx.stroke()
        // Moving packet pulse
        const px = ax1 + ((localT * 2.5) % 1) * (ax2 - ax1)
        ctx.fillStyle = isDark ? '#c0f878' : '#2563eb'
        ctx.beginPath()
        ctx.arc(px, boxY + 52, 6, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.globalAlpha = 0.25 + reveal * 0.75
      ctx.fillStyle = active
        ? isDark
          ? '#1e293b'
          : '#0f172a'
        : isDark
          ? '#151923'
          : '#ffffff'
      roundRect(bx, boxY + lift, boxW, 104, 18)
      ctx.fill()
      ctx.strokeStyle = active
        ? isDark
          ? '#c0f878'
          : '#2563eb'
        : isDark
          ? '#334155'
          : '#cbd5e1'
      ctx.lineWidth = active ? 3 : 2
      ctx.stroke()

      ctx.fillStyle = active
        ? isDark
          ? '#c0f878'
          : '#ffffff'
        : isDark
          ? '#f8fafc'
          : '#0f172a'
      ctx.font = '700 24px Inter, system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(String(label).slice(0, 18), bx + boxW / 2, boxY + lift + 60)
      ctx.textAlign = 'left'
      ctx.globalAlpha = 1
    })

    // Subtle card footer tag
    ctx.fillStyle = isDark ? 'rgba(148,163,184,0.75)' : 'rgba(100,116,139,0.8)'
    ctx.font = '600 15px Inter, system-ui, sans-serif'
    ctx.fillText(
      paper.arxiv ? `arXiv:${paper.arxiv}` : 'Uploaded PDF Explainer',
      cardX + 44,
      cardY + cardH - 28,
    )

    // Caption bar
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.font = '500 24px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    wrapText(slide.caption, W / 2, 578, W - 220, 32, 2)
    ctx.textAlign = 'left'

    // Segmented progress bar
    const barW = W - 152
    const segGap = 8
    const segW = (barW - segGap * (slides.length - 1)) / slides.length
    slides.forEach((_, i) => {
      const sx = 76 + i * (segW + segGap)
      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      roundRect(sx, 654, segW, 7, 4)
      ctx.fill()
      const fill = i < sIdx ? 1 : i === sIdx ? localT : 0
      if (fill > 0) {
        ctx.fillStyle = '#c0f878'
        roundRect(sx, 654, Math.max(6, segW * fill), 7, 4)
        ctx.fill()
      }
    })

    // Subtle watermark
    ctx.fillStyle = 'rgba(248,250,252,0.5)'
    ctx.font = '600 15px Inter, system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('Made with Paperloop · interactive explainers', W - 76, 692)
    ctx.textAlign = 'left'
  }

  return new Promise((resolve, reject) => {
    const closeAudio = () => {
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {})
      }
    }
    recorder.onerror = () => {
      closeAudio()
      reject(new Error('Could not record explainer video.'))
    }
    recorder.onstop = () => {
      closeAudio()
      const blob = new Blob(chunks, { type: mime })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = (paper.short || 'paperloop').replace(/[^a-z0-9]+/gi, '-') + '-reel.webm'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      resolve(blob)
    }

    recorder.start(250)
    const start = performance.now()
    let lastSlideIdx = -1
    const tick = (now) => {
      const elapsed = (now - start) / 1000
      const curSlideIdx = Math.min(slides.length - 1, Math.floor(elapsed / SEC_PER_SLIDE))
      if (curSlideIdx !== lastSlideIdx) {
        lastSlideIdx = curSlideIdx
        playChime?.(curSlideIdx)
        const buf = ttsBuffers[curSlideIdx]
        if (buf && audioCtx && voiceGain && audioCtx.state !== 'closed') {
          try {
            const src = audioCtx.createBufferSource()
            src.buffer = buf
            src.connect(voiceGain)
            src.start(0, 0, Math.max(0.5, SEC_PER_SLIDE - 0.15))
          } catch {}
        }
      }
      drawFrame(Math.min(totalSec, elapsed))
      onProgress?.(Math.min(1, elapsed / totalSec))
      if (elapsed < totalSec) {
        requestAnimationFrame(tick)
      } else {
        setTimeout(() => recorder.stop(), 180)
      }
    }
    requestAnimationFrame(tick)
  })
}

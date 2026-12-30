// Studio-quality audio engine: Web Audio API micro-SFX + smart natural speech synthesis
// Zero external audio assets needed — works 100% offline in both standalone and server modes.

let audioCtx = null
const getCtx = () => {
  try {
    if (typeof window === 'undefined') return null
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
    return audioCtx
  } catch {
    return null
  }
}

// Gentle pentatonic slide transition chime (very soft, warm)
export function playSlideCue(index = 0) {
  try {
    const ctx = getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    if (!Number.isFinite(now)) return
    const notes = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99] // G4 A4 C5 D5 E5 G5
    const safeIdx = Math.abs(Math.trunc(Number.isFinite(index) ? index : 0)) % notes.length
    const freq = notes[safeIdx]
    if (!Number.isFinite(freq)) return
    const osc = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc2.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    osc2.frequency.setValueAtTime(freq * 2, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.022)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
    osc.connect(gain)
    osc2.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc2.start(now)
    osc.stop(now + 0.45)
    osc2.stop(now + 0.45)
  } catch {}
}

// Crisp subtle tactile tick when clicking interactive diagram elements
export function playClickCue() {
  try {
    const ctx = getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    if (!Number.isFinite(now)) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(760, now)
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.04)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.032, now + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.06)
  } catch {}
}

// Warm resolving chord when an explainer finishes
export function playCompleteCue() {
  try {
    const ctx = getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    if (!Number.isFinite(now)) return
    ;[523.25, 659.25, 783.99].forEach((freq, i) => {
      const t = now + i * 0.075
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.038, t + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.76)
    })
  } catch {}
}

// Score voices to surface the most natural, expressive narrator voices first
const VOICE_PREFS = [
  [/natural|neural|online.*natural/i, 60],
  [/premium|enhanced/i, 45],
  [/\b(ava|zoe|allison|serena|aria|jenny|ryan|guy|sonia|libby)\b/i, 36],
  [/samantha|daniel|karen|moira|tessa|oliver|rishi/i, 28],
  [/google us english|google uk english/i, 24],
  [/en[-_]us|en[-_]gb|en[-_]in/i, 12],
  [/^en/i, 6],
  [/espeak|novelty|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|pipe organ|trinoids|whisper|zarvox/i, -80],
]

export function scoreVoice(v) {
  let score = 0
  const label = `${v.name} ${v.lang}`
  for (const [re, pts] of VOICE_PREFS) {
    if (re.test(label)) score += pts
  }
  if (!v.localService) score += 6
  return score
}

export function getRankedVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return []
  return window.speechSynthesis
    .getVoices()
    .filter((v) => /^en/i.test(v.lang))
    .sort((a, b) => scoreVoice(b) - scoreVoice(a))
}

export function pickBestVoice(preferredName = '') {
  const list = getRankedVoices()
  if (preferredName) {
    const exact = list.find((v) => v.name === preferredName)
    if (exact) return exact
  }
  return list[0] || null
}

// Split script into natural sentence-length chunks so pacing feels conversational
export function splitIntoSentences(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

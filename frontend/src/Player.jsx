import React, { useEffect, useState, useRef, forwardRef, useImperativeHandle } from 'react'
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Captions,
  RotateCcw,
  SkipForward,
  AudioLines,
  SlidersHorizontal,
} from 'lucide-react'
import { art, time, standalone } from './data'
import DiagramStage from './diagrams/DiagramStage'
import QuizCard from './diagrams/QuizCard'
import {
  getRankedVoices,
  pickBestVoice,
  splitIntoSentences,
  playSlideCue,
  playClickCue,
  playCompleteCue,
} from './audio'
import { getNarrationScript } from './narration'

const VOICE_KEY = 'paperloop.voice'
const SFX_KEY = 'paperloop.sfx'

export default forwardRef(function Player(
  { p, next, back, auto, start, notify, count, blocked, onMaster },
  ref,
) {
  const [clock, setClock] = useState(0),
    [playing, play] = useState(start),
    [speed, rate] = useState(1)
  const [exploring, setExploring] = useState(true)
  const [cc, caption] = useState(true),
    [sound, voice] = useState(true),
    [full, setFull] = useState(false)
  const [narrating, setNarrating] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const [liveCaption, setLiveCaption] = useState('')
  const [spokenChar, setSpokenChar] = useState(-1)
  const [pausedToExplore, setPausedToExplore] = useState(false)
  const [autoPauseInteract, setAutoPauseInteract] = useState(false)
  const [syncToVoice, setSyncToVoice] = useState(true)
  const [sfx, setSfx] = useState(() => {
    try {
      return localStorage.getItem(SFX_KEY) !== '0'
    } catch {
      return true
    }
  })
  const [voices, setVoices] = useState(() => getRankedVoices())
  const [voiceName, setVoiceName] = useState(() => {
    try {
      return localStorage.getItem(VOICE_KEY) || ''
    } catch {
      return ''
    }
  })
  const [audioMenu, setAudioMenu] = useState(false)
  const [hdTtsAvailable, setHdTtsAvailable] = useState(false)
  const [useHdTts, setUseHdTts] = useState(false)

  const box = useRef(null),
    timer = useRef(),
    touch = useRef(),
    audioEl = useRef(null),
    prefetchRef = useRef(new Map()),
    lastSlide = useRef(-1),
    speechDone = useRef(true)

  const safeMaxSlide = Math.max(0, (p.slides?.length || 1) - 1)
  const finished = clock >= p.seconds
  const n = Math.max(0, Math.min(safeMaxSlide, Math.floor(Math.max(0, clock) / 10))),
    slide = p.slides?.[n]
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null

  // Detect optional server HD TTS availability (only in server mode)
  useEffect(() => {
    if (standalone) return
    let active = true
    fetch('/api/tts/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.enabled) {
          setHdTtsAvailable(true)
          setUseHdTts(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Reload voices asynchronously when browser populates them (Chrome/Safari/Edge)
  useEffect(() => {
    if (!synth) return
    const refresh = () => setVoices(getRankedVoices())
    refresh()
    synth.addEventListener?.('voiceschanged', refresh)
    return () => synth.removeEventListener?.('voiceschanged', refresh)
  }, [synth])

  const seek = (s) => {
    setClock(Math.max(0, Math.min(p.seconds, s)))
    setExploring(true)
    setPausedToExplore(false)
    setNarrating((v) => v + 1)
  }

  function toggle() {
    if (finished) seek(0)
    setExploring(true)
    setPausedToExplore(false)
    setAudioMenu(false)
    play(!playing || finished)
  }

  useImperativeHandle(ref, () => ({
    seek(s) {
      seek(s)
      play(true)
      box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    },
    toggle,
  }))

  useEffect(() => {
    if (blocked) play(false)
  }, [blocked])

  // Subtle chime on slide transitions while playing
  useEffect(() => {
    if (!playing || !sfx || finished) return
    if (lastSlide.current !== n) {
      lastSlide.current = n
      playSlideCue(n)
    }
  }, [playing, n, sfx, finished])

  // Smooth 60fps clock via requestAnimationFrame (pauses neatly when waiting for narrator)
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let then = performance.now()
    const tick = (now) => {
      const delta = Math.max(0, Math.min(0.15, ((now - then) * speed) / 1000))
      then = now
      setClock((c) => {
        const cur = Math.max(0, c)
        const curSlide = Math.max(0, Math.min(safeMaxSlide, Math.floor(cur / 10)))
        const slideEnd = (curSlide + 1) * 10
        const holdForVoice =
          syncToVoice && sound && !speechDone.current && cur + delta >= slideEnd - 0.15
        if (holdForVoice) return slideEnd - 0.15
        return Math.max(0, Math.min(p.seconds, cur + delta))
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, syncToVoice, sound, p.seconds, p.slides.length])

  useEffect(() => {
    if (finished && playing) {
      play(false)
      setSpeaking(false)
      setLiveCaption('')
      if (sfx) playCompleteCue()
    }
  }, [finished, playing])

  // Rich narrated explanation (HD server TTS if enabled, else upgraded chunked natural speechSynthesis)
  useEffect(() => {
    if (!playing || !sound || finished || !slide) {
      speechDone.current = true
      setSpeaking(false)
      setLiveCaption('')
      setSpokenChar(-1)
      audioEl.current?.pause()
      synth?.cancel()
      return
    }

    const script = getNarrationScript(p, slide, n)
    speechDone.current = false
    let active = true

    // Pre-fetch next slide HD TTS audio in the background so transitions stay seamless
    if (useHdTts && hdTtsAvailable && !standalone && n + 1 < p.slides.length) {
      const nextKey = `${p.id}-${n + 1}`
      if (!prefetchRef.current.has(nextKey)) {
        const nextScript = getNarrationScript(p, p.slides[n + 1], n + 1)
        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: nextScript }),
        })
          .then((r) => (r.ok ? r.blob() : null))
          .then((blob) => {
            if (blob) prefetchRef.current.set(nextKey, URL.createObjectURL(blob))
          })
          .catch(() => {})
      }
    }

    const advanceIfWaiting = () => {
      if (!active) return
      speechDone.current = true
      setSpeaking(false)
      setLiveCaption('')
      setSpokenChar(-1)
      setClock((c) => {
        const slideEnd = (n + 1) * 10
        if (syncToVoice && c >= slideEnd - 0.35 && c < p.seconds) {
          return Math.min(p.seconds, slideEnd + 0.05)
        }
        return c
      })
    }

    // Option A: Server HD neural voiceover (uses prefetched blob if ready)
    if (useHdTts && hdTtsAvailable && !standalone) {
      setSpeaking(true)
      setLiveCaption(slide.caption)
      setSpokenChar(-1)
      const controller = new AbortController()
      const cacheKey = `${p.id}-${n}`
      const cachedUrl = prefetchRef.current.get(cacheKey)
      const playBlobUrl = (blobUrl, revokeAfter = false) => {
        if (!active) return
        const el = new Audio(blobUrl)
        el.playbackRate = speed
        audioEl.current = el
        el.onended = () => {
          if (revokeAfter) URL.revokeObjectURL(blobUrl)
          advanceIfWaiting()
        }
        el.onerror = () => {
          if (revokeAfter) URL.revokeObjectURL(blobUrl)
          setUseHdTts(false)
          advanceIfWaiting()
        }
        el.play().catch(() => {
          setUseHdTts(false)
          advanceIfWaiting()
        })
      }
      if (cachedUrl) {
        playBlobUrl(cachedUrl, false)
      } else {
        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: script }),
          signal: controller.signal,
        })
          .then((res) => {
            if (!res.ok) throw new Error('tts-fallback')
            return res.blob()
          })
          .then((blob) => {
            const url = URL.createObjectURL(blob)
            prefetchRef.current.set(cacheKey, url)
            playBlobUrl(url, false)
          })
          .catch(() => {
            if (active) setUseHdTts(false)
          })
      }
      return () => {
        active = false
        controller.abort()
        audioEl.current?.pause()
      }
    }

    // Option B: Upgraded natural browser narration split into breathing sentence chunks
    if (!synth) {
      voice(false)
      speechDone.current = true
      notify('Narration unavailable here. Captions are on.')
      caption(true)
      return
    }

    synth.cancel()
    const chunks = splitIntoSentences(script)
    const chosen = pickBestVoice(voiceName)
    let idx = 0

    const speakNext = () => {
      if (!active) return
      if (idx >= chunks.length) {
        advanceIfWaiting()
        return
      }
      const line = chunks[idx++]
      setSpeaking(true)
      setLiveCaption(line)
      setSpokenChar(0)
      const msg = new SpeechSynthesisUtterance(line)
      msg.lang = chosen?.lang || 'en-US'
      if (chosen) msg.voice = chosen
      msg.rate = Math.min(2.0, Math.max(0.75, 0.96 * speed))
      msg.pitch = 1.0
      msg.onboundary = (e) => {
        if (active && typeof e.charIndex === 'number') setSpokenChar(e.charIndex)
      }
      msg.onend = () => {
        if (active) {
          setSpokenChar(-1)
          setTimeout(speakNext, 160)
        }
      }
      msg.onerror = (e) => {
        if (!active || ['interrupted', 'canceled'].includes(e.error)) return
        voice(false)
        caption(true)
        speechDone.current = true
        setSpeaking(false)
        setSpokenChar(-1)
        notify('No speech voice available. Captions are on.')
      }
      synth.speak(msg)
    }

    speakNext()
    return () => {
      active = false
      synth.cancel()
    }
  }, [playing, sound, n, speed, narrating, finished, voiceName, useHdTts, hdTtsAvailable, p.id])

  // Test current voice with a short friendly line
  function testVoice() {
    if (!synth) {
      notify('Speech synthesis unavailable in this browser.')
      return
    }
    synth.cancel()
    if (sfx) playClickCue()
    const chosen = pickBestVoice(voiceName)
    const sample = new SpeechSynthesisUtterance(
      'Hi! I will walk you through every diagram step by step.',
    )
    sample.lang = chosen?.lang || 'en-US'
    if (chosen) sample.voice = chosen
    sample.rate = 0.96 * speed
    sample.onstart = () => setSpeaking(true)
    sample.onend = () => setSpeaking(false)
    sample.onerror = () => setSpeaking(false)
    synth.speak(sample)
  }

  function handleVoiceChange(name) {
    if (name === '__hd__') {
      setUseHdTts(true)
      return
    }
    setUseHdTts(false)
    setVoiceName(name)
    try {
      localStorage.setItem(VOICE_KEY, name)
    } catch {}
    setNarrating((v) => v + 1)
  }

  function toggleSfx() {
    const nextVal = !sfx
    setSfx(nextVal)
    try {
      localStorage.setItem(SFX_KEY, nextVal ? '1' : '0')
    } catch {}
    if (nextVal) playClickCue()
  }

  useEffect(() => {
    const change = () => setFull(Boolean(document.fullscreenElement))
    const hidden = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('fullscreenchange', change)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])

  const expand = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (box.current.requestFullscreen) await box.current.requestFullscreen()
      else setFull(!full)
    } catch {
      setFull(!full)
    }
  }

  const Icon = finished ? RotateCcw : playing ? Pause : Play
  const showDiagram = (exploring || clock > 0) && !finished && p.slides?.length > 0
  const slideProgress = Math.min(1, Math.max(0, (clock - n * 10) / 10))
  const captionToShow = liveCaption || slide?.caption || ''

  return (
    <div
      ref={box}
      className={
        'player ' +
        (playing ? 'playing ' : '') +
        (showDiagram ? 'dx-active ' : '') +
        (full ? 'full' : '')
      }
      style={{ '--progress': (p.seconds ? (clock / p.seconds) * 100 : 0) + '%' }}
      onClick={(e) => {
        const hitInteractive = e.target.closest('.dx-btn, .dx-tok, .dx-node-btn, .dx-matrix-row, .dx-slider')
        if (hitInteractive) {
          if (sfx) playClickCue()
          if (autoPauseInteract && playing) {
            play(false)
            setPausedToExplore(true)
          }
        }
        if (audioMenu && !e.target.closest('.dx-audio-menu, .dx-audio-btn')) {
          setAudioMenu(false)
        }
      }}
      onTouchStart={(e) => (touch.current = e.touches[0])}
      onTouchEnd={(e) => {
        if (!touch.current || e.target.closest('.controls, .dx-card, .dx-audio-menu')) return
        const dx = e.changedTouches[0].clientX - touch.current.clientX,
          dy = e.changedTouches[0].clientY - touch.current.clientY
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) dx < 0 ? next(false) : back()
      }}
    >
      <img alt="" className="backdrop" src={art(p.id)} />
      <div className="shade" />
      <div className="videoTag">
        {speaking ? (
          <span className="dx-wave" aria-label="Narrating">
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : (
          <AudioLines size={15} />
        )}
        {speaking ? 'Explaining' : p.topics[0]}
      </div>
      {showDiagram && (
        <DiagramStage
          paper={p}
          slideIndex={n}
          slide={{ ...slide, caption: captionToShow }}
          progress={slideProgress}
          cc={cc}
          spokenChar={spokenChar}
          pausedToExplore={pausedToExplore}
        />
      )}
      {finished && (
        <QuizCard
          paper={p}
          onReplay={() => {
            seek(0)
            play(true)
          }}
          onNext={() => next(true)}
          hasNext={count > 1}
          onMaster={onMaster}
        />
      )}
      <button
        className="watch"
        aria-label={playing ? 'Pause explainer' : finished ? 'Replay explainer' : 'Play explainer'}
        onClick={toggle}
      >
        {!playing && !showDiagram && !finished && (
          <span>
            <Icon
              fill={finished ? 'none' : 'currentColor'}
              size={32}
              strokeWidth={finished ? 2 : 1}
            />
          </span>
        )}
      </button>

      {audioMenu && (
        <div className="dx-audio-menu" role="dialog" aria-label="Sound settings">
          <div className="dx-audio-title">Narrator & sound</div>
          <label className="dx-audio-field">
            <span>Voice</span>
            <select
              value={useHdTts ? '__hd__' : voiceName}
              onChange={(e) => handleVoiceChange(e.target.value)}
            >
              {hdTtsAvailable && <option value="__hd__">HD AI Voice (Studio)</option>}
              {voices.length === 0 && <option value="">Default browser voice</option>}
              {voices.slice(0, 14).map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </label>
          <label className="dx-audio-check">
            <input type="checkbox" checked={sfx} onChange={toggleSfx} />
            <span>Slide chimes & click sounds</span>
          </label>
          <label className="dx-audio-check">
            <input
              type="checkbox"
              checked={syncToVoice}
              onChange={(e) => setSyncToVoice(e.target.checked)}
            />
            <span>Wait for voice before next slide</span>
          </label>
          <label className="dx-audio-check">
            <input
              type="checkbox"
              checked={autoPauseInteract}
              onChange={(e) => setAutoPauseInteract(e.target.checked)}
            />
            <span>Auto-pause when exploring diagram</span>
          </label>
          <button type="button" className="dx-audio-test" onClick={testVoice}>
            Preview voice
          </button>
        </div>
      )}

      <div className="controls">
        <div className="dx-segments" role="group" aria-label="Jump to slide">
          {p.slides.map((s, i) => {
            const fill =
              i < n ? 100 : i === n ? Math.min(100, Math.max(0, slideProgress * 100)) : 0
            return (
              <button
                key={i}
                type="button"
                className="dx-seg"
                title={`Slide ${i + 1}: ${s.heading}`}
                aria-label={`Jump to slide ${i + 1}: ${s.heading}`}
                aria-current={i === n ? 'true' : undefined}
                onClick={() => seek(i * 10)}
              >
                <i style={{ width: `${fill}%` }} />
              </button>
            )
          })}
        </div>
        <div className="row">
          <button title={playing ? 'Pause' : 'Play'} onClick={toggle}>
            <Icon size={18} fill="currentColor" />
          </button>
          {count > 1 && (
            <button title="Next explainer" onClick={() => next(playing)}>
              <SkipForward size={17} fill="currentColor" />
            </button>
          )}
          <button
            title={sound ? 'Mute narration' : 'Enable narration'}
            onClick={() => voice(!sound)}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <span className="clock">
            {time(clock)} <em>/</em> {time(p.seconds)}
          </span>
          <span className="grow" />
          <button
            title="Voice & sound settings"
            className={'dx-audio-btn ' + (audioMenu ? 'on' : '')}
            onClick={() => setAudioMenu((v) => !v)}
          >
            <SlidersHorizontal size={17} />
          </button>
          <button
            title="Playback speed"
            className="speed"
            onClick={() => rate({ 1: 1.25, 1.25: 1.5, 1.5: 2, 2: 0.75, '.75': 1 }[speed] || 1)}
          >
            {speed}×
          </button>
          <button
            title="Captions"
            aria-pressed={cc}
            onClick={() => caption(!cc)}
            className={cc ? 'cc' : ''}
          >
            <Captions />
          </button>
          <button title={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={expand}>
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </div>
    </div>
  )
})

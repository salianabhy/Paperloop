import React, { useEffect, useState, useRef, useCallback } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Captions,
  Maximize,
  Minimize,
  Download,
  FileText,
  ArrowUpRight,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'
import { url, time, standalone, request } from '../data'
import { getRankedVoices, pickBestVoice, splitIntoSentences } from '../audio'
import { exportReelWebm } from '../recorder'
import LectureScene from './LectureScenes'
import { buildClientLecture } from './clientLecture'
import './lecture.css'

function WordCaption({ text, charIndex }) {
  if (charIndex == null || charIndex < 0) return text
  const parts = text.split(/(\s+)/)
  let pos = 0
  return parts.map((tok, i) => {
    const start = pos
    pos += tok.length
    if (/^\s+$/.test(tok)) return tok
    const active = charIndex >= start && charIndex < pos
    return active ? <mark key={i} className="lx-word-lit">{tok}</mark> : tok
  })
}

export default function LecturePlayer({ paper, notify }) {
  const [status, setStatus] = useState('loading') // loading | missing | queued | running | ready | error
  const [progressPct, setProgressPct] = useState(0)
  const [stage, setStage] = useState('')
  const [errText, setErrText] = useState('')
  const [lecture, setLecture] = useState(null)

  const [chIdx, setChIdx] = useState(0)
  const [chClock, setChClock] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [sound, setSound] = useState(true)
  const [cc, setCc] = useState(true)
  const [full, setFull] = useState(false)
  const [liveLine, setLiveLine] = useState('')
  const [spokenChar, setSpokenChar] = useState(-1)
  const [completed, setCompleted] = useState([])
  const [quizPick, setQuizPick] = useState(null)
  const [exporting, setExporting] = useState(null)
  const [voices, setVoices] = useState(() => getRankedVoices())
  const [voiceName, setVoiceName] = useState('')
  const [hdTtsAvailable, setHdTtsAvailable] = useState(false)
  const [useHdTts, setUseHdTts] = useState(false)

  const boxRef = useRef(null)
  const pollRef = useRef(null)
  const speechDoneRef = useRef(true)
  const audioElRef = useRef(null)
  const prefetchRef = useRef(new Map())
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null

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

  useEffect(() => {
    if (!synth) return
    const refresh = () => setVoices(getRankedVoices())
    refresh()
    synth.addEventListener?.('voiceschanged', refresh)
    return () => synth.removeEventListener?.('voiceschanged', refresh)
  }, [synth])

  // Load cached lecture or start background generation
  const startGeneration = useCallback(
    async (force = false) => {
      if (standalone) {
        setStatus('running')
        setProgressPct(45)
        setStage('Analyzing paper & building 12-chapter storyboard…')
        setTimeout(() => {
          const lec = buildClientLecture(paper)
          setLecture(lec)
          setStatus('ready')
          setProgressPct(100)
          setChIdx(0)
          setChClock(0)
        }, 320)
        return
      }
      try {
        setStatus('queued')
        setErrText('')
        setProgressPct(6)
        setStage('Queued for analysis')
        const res = await request(`lectures/${paper.id}/generate`, 'POST', { force })
        if (res.status === 'ready' && res.lecture) {
          setLecture(res.lecture)
          setStatus('ready')
          setProgressPct(100)
        } else {
          setStatus(res.status || 'running')
          setProgressPct(res.progress || 10)
          setStage(res.stage || 'Parsing paper…')
        }
      } catch (e) {
        setStatus('error')
        setErrText(e.message || 'Could not start deep lecture generation.')
      }
    },
    [paper],
  )

  useEffect(() => {
    let active = true
    setPlaying(false)
    setChIdx(0)
    setChClock(0)
    setCompleted([])
    setQuizPick(null)
    if (standalone) {
      startGeneration(false)
      return () => {
        active = false
      }
    }
    setStatus('loading')
    request(`lectures/${paper.id}`)
      .then((res) => {
        if (!active) return
        if (res.status === 'ready' && res.lecture) {
          setLecture(res.lecture)
          setStatus('ready')
        } else if (res.status === 'running' || res.status === 'queued') {
          setStatus(res.status)
          setProgressPct(res.progress || 10)
          setStage(res.stage || 'Analyzing paper…')
        } else if (res.status === 'error') {
          setStatus('error')
          setErrText(res.error || 'Previous generation failed.')
        } else {
          startGeneration(false)
        }
      })
      .catch(() => {
        if (active) startGeneration(false)
      })
    return () => {
      active = false
      clearInterval(pollRef.current)
    }
  }, [paper.id, startGeneration])

  // Poll async backend job while queued/running
  useEffect(() => {
    if (standalone || !['queued', 'running'].includes(status)) return
    pollRef.current = setInterval(async () => {
      try {
        const res = await request(`lectures/${paper.id}`)
        if (res.status === 'ready' && res.lecture) {
          clearInterval(pollRef.current)
          setLecture(res.lecture)
          setProgressPct(100)
          setStage('Ready')
          setStatus('ready')
        } else if (res.status === 'error') {
          clearInterval(pollRef.current)
          setStatus('error')
          setErrText(res.error || 'Lecture generation failed.')
        } else {
          setStatus(res.status || 'running')
          setProgressPct(res.progress || 15)
          setStage(res.stage || 'Building chapters…')
        }
      } catch {}
    }, 900)
    return () => clearInterval(pollRef.current)
  }, [status, paper.id])

  const chapters = lecture?.chapters || []
  const chapter = chapters[chIdx]
  const chDur = chapter?.duration || 50
  const chProgress = Math.min(1, Math.max(0, chClock / Math.max(1, chDur)))

  const goChapter = (idx) => {
    const nextIdx = Math.max(0, Math.min(chapters.length - 1, idx))
    synth?.cancel()
    setChIdx(nextIdx)
    setChClock(0)
    setQuizPick(null)
    setLiveLine('')
    setSpokenChar(-1)
  }

  // Smooth 60fps chapter clock synchronized to narration
  useEffect(() => {
    if (!playing || !chapter) return
    let raf = 0
    let then = performance.now()
    const tick = (now) => {
      const delta = Math.max(0, Math.min(0.15, ((now - then) * speed) / 1000))
      then = now
      setChClock((c) => {
        const next = Math.max(0, c + delta)
        if (sound && !speechDoneRef.current && next >= chDur - 0.25) return chDur - 0.25
        if (next >= chDur) {
          setCompleted((prev) => (prev.includes(chIdx) ? prev : [...prev, chIdx]))
          if (chIdx + 1 < chapters.length) {
            setTimeout(() => goChapter(chIdx + 1), 0)
            return chDur
          } else {
            setPlaying(false)
            return chDur
          }
        }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, chIdx, chDur, sound, chapters.length, chapter])

  // Natural sentence-chunked narration (HD Server TTS when enabled, else browser speechSynthesis)
  useEffect(() => {
    if (!playing || !sound || !chapter) {
      speechDoneRef.current = true
      setLiveLine('')
      setSpokenChar(-1)
      audioElRef.current?.pause()
      synth?.cancel()
      return
    }

    let active = true
    speechDoneRef.current = false

    // Pre-fetch next chapter HD TTS audio in the background
    if (useHdTts && hdTtsAvailable && !standalone && chIdx + 1 < chapters.length) {
      const nextCh = chapters[chIdx + 1]
      const nextKey = `${paper.id}-${nextCh.id}`
      if (!prefetchRef.current.has(nextKey)) {
        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: nextCh.narration.slice(0, 1400) }),
        })
          .then((r) => (r.ok ? r.blob() : null))
          .then((blob) => {
            if (blob) prefetchRef.current.set(nextKey, URL.createObjectURL(blob))
          })
          .catch(() => {})
      }
    }

    if (useHdTts && hdTtsAvailable && !standalone) {
      setLiveLine(chapter.narration.slice(0, 190))
      setSpokenChar(-1)
      const controller = new AbortController()
      const cacheKey = `${paper.id}-${chapter.id}`
      const cachedUrl = prefetchRef.current.get(cacheKey)
      const playUrl = (blobUrl) => {
        if (!active) return
        const el = new Audio(blobUrl)
        el.playbackRate = speed
        audioElRef.current = el
        el.onended = () => {
          if (active) speechDoneRef.current = true
        }
        el.onerror = () => {
          if (active) {
            setUseHdTts(false)
            speechDoneRef.current = true
          }
        }
        el.play().catch(() => {
          if (active) {
            setUseHdTts(false)
            speechDoneRef.current = true
          }
        })
      }
      if (cachedUrl) {
        playUrl(cachedUrl)
      } else {
        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chapter.narration.slice(0, 1400) }),
          signal: controller.signal,
        })
          .then((r) => {
            if (!r.ok) throw new Error('tts-fallback')
            return r.blob()
          })
          .then((blob) => {
            const urlObj = URL.createObjectURL(blob)
            prefetchRef.current.set(cacheKey, urlObj)
            playUrl(urlObj)
          })
          .catch(() => {
            if (active) setUseHdTts(false)
          })
      }
      return () => {
        active = false
        controller.abort()
        audioElRef.current?.pause()
      }
    }

    if (!synth) {
      speechDoneRef.current = true
      setSound(false)
      return
    }
    synth.cancel()
    const chunks = splitIntoSentences(chapter.narration)
    const chosen = pickBestVoice(voiceName)
    let i = 0

    const nextChunk = () => {
      if (!active) return
      if (i >= chunks.length) {
        speechDoneRef.current = true
        setLiveLine('')
        setSpokenChar(-1)
        return
      }
      const line = chunks[i++]
      setLiveLine(line)
      setSpokenChar(0)
      const u = new SpeechSynthesisUtterance(line)
      if (chosen) u.voice = chosen
      u.lang = chosen?.lang || 'en-US'
      u.rate = Math.min(2, Math.max(0.75, 0.96 * speed))
      u.onboundary = (e) => {
        if (active && typeof e.charIndex === 'number') setSpokenChar(e.charIndex)
      }
      u.onend = () => {
        if (active) setTimeout(nextChunk, 180)
      }
      u.onerror = () => {
        if (!active) return
        speechDoneRef.current = true
        setSpokenChar(-1)
      }
      synth.speak(u)
    }
    nextChunk()
    return () => {
      active = false
      synth.cancel()
    }
  }, [playing, sound, chIdx, speed, voiceName, chapter, synth, useHdTts, hdTtsAvailable, paper.id, chapters])

  useEffect(() => {
    const onFs = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await boxRef.current?.requestFullscreen?.()
    } catch {
      setFull((v) => !v)
    }
  }

  async function downloadVideo() {
    if (!lecture) return
    setExporting(0)
    try {
      const pseudo = {
        ...paper,
        slides: lecture.chapters.slice(0, 12).map((ch) => ({
          heading: ch.title,
          caption: ch.narration.slice(0, 140),
          diagram: [ch.category, ch.scene?.type?.replace('_', ' ') || 'concept', `p. ${ch.sources?.[0]?.page || 1}`],
          scene: ch.scene,
        })),
      }
      await exportReelWebm(pseudo, (pct) => setExporting(Math.round(pct * 100)))
      notify?.('Full 12-chapter lecture video exported as .webm!')
    } catch (e) {
      notify?.(e.message || 'Could not export video.')
    } finally {
      setExporting(null)
    }
  }

  if (status === 'loading' || status === 'queued' || status === 'running') {
    return (
      <div className="lx-gen-card">
        <div className="lx-gen-icon"><Sparkles size={22} /></div>
        <h2>Building your 10-minute deep lecture</h2>
        <p>{stage || 'Parsing sections, equations, figures, and designing animated scenes…'}</p>
        <div className="lx-gen-bar"><i style={{ width: `${Math.max(8, progressPct)}%` }} /></div>
        <span className="lx-mono lx-gen-pct">{progressPct}%</span>
      </div>
    )
  }

  if (status === 'error' || !lecture || !chapter) {
    return (
      <div className="lx-gen-card">
        <div className="lx-gen-icon err"><AlertTriangle size={22} /></div>
        <h2>Could not generate deep lecture</h2>
        <p>{errText || 'An unexpected error interrupted generation.'}</p>
        <button className="action primary" onClick={() => startGeneration(true)}>
          <RefreshCw size={15} /> Retry generation
        </button>
      </div>
    )
  }

  const totalElapsed = (chapter.startTime || 0) + chClock
  const ver = lecture.verification || {}

  return (
    <div className="lx-shell">
      <div className="lx-main">
        {/* Video viewport */}
        <div ref={boxRef} className={`lx-player ${full ? 'is-full' : ''}`}>
          <LectureScene scene={chapter.scene} progress={chProgress} paper={paper} key={chapter.id} />

          {cc && (liveLine || chapter.narration) && (
            <div className="lx-caption-overlay">
              <WordCaption text={liveLine || chapter.narration.slice(0, 175)} charIndex={spokenChar} />
            </div>
          )}

          <div className="lx-controls">
            <div
              className="lx-scrubber"
              role="group"
              aria-label="Chapter timeline"
            >
              {chapters.map((ch, i) => {
                const fill = i < chIdx ? 100 : i === chIdx ? chProgress * 100 : 0
                return (
                  <button
                    key={ch.id}
                    type="button"
                    title={`${i + 1}. ${ch.title}`}
                    className={`lx-seg ${i === chIdx ? 'current' : ''}`}
                    onClick={() => goChapter(i)}
                  >
                    <i style={{ width: `${fill}%` }} />
                  </button>
                )
              })}
            </div>
            <div className="lx-ctrl-row">
              <button type="button" onClick={() => goChapter(chIdx - 1)} disabled={chIdx === 0} title="Previous chapter">
                <ChevronLeft size={18} />
              </button>
              <button type="button" className="lx-play-btn" onClick={() => setPlaying((p) => !p)} title={playing ? 'Pause' : 'Play'}>
                {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              </button>
              <button type="button" onClick={() => goChapter(chIdx + 1)} disabled={chIdx >= chapters.length - 1} title="Next chapter">
                <ChevronRight size={18} />
              </button>
              <button type="button" onClick={() => setChClock(0)} title="Replay chapter">
                <RotateCcw size={16} />
              </button>
              <span className="lx-time">
                {time(totalElapsed)} <em>/</em> {time(lecture.totalSeconds)}
              </span>
              <span className="grow" />
              <select
                className="lx-voice-sel"
                aria-label="Narration voice"
                value={useHdTts ? '__hd__' : voiceName}
                onChange={(e) => {
                  if (e.target.value === '__hd__') setUseHdTts(true)
                  else {
                    setUseHdTts(false)
                    setVoiceName(e.target.value)
                  }
                }}
              >
                {hdTtsAvailable && <option value="__hd__">HD AI Voice (Studio)</option>}
                <option value="">Auto voice</option>
                {voices.slice(0, 8).map((v) => (
                  <option key={v.name} value={v.name}>{v.name}</option>
                ))}
              </select>
              <button type="button" onClick={() => setSound((s) => !s)} title={sound ? 'Mute' : 'Unmute'}>
                {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
              <button
                type="button"
                className="lx-speed-btn"
                onClick={() => setSpeed((s) => ({ 1: 1.25, 1.25: 1.5, 1.5: 2, 2: 0.75, 0.75: 1 }[s] || 1))}
              >
                {speed}×
              </button>
              <button type="button" className={cc ? 'on' : ''} onClick={() => setCc((c) => !c)} title="Toggle captions">
                <Captions size={18} />
              </button>
              <button type="button" onClick={toggleFull} title="Fullscreen">
                {full ? <Minimize size={17} /> : <Maximize size={17} />}
              </button>
            </div>
          </div>
        </div>

        {/* Chapter meta, actions & grounding */}
        <div className="lx-meta-card">
          <div className="row between wrap">
            <div>
              <span className="eyebrow">
                Chapter {chIdx + 1} of {chapters.length} · {chapter.category}
              </span>
              <h2>{chapter.title}</h2>
            </div>
            <div className="row wrap">
              <button className="action" disabled={exporting !== null} onClick={downloadVideo}>
                <Download size={15} />
                {exporting !== null ? `Exporting ${exporting}%…` : 'Download video'}
              </button>
              <a className="action" href={url(paper)} target="_blank" rel="noreferrer">
                <FileText size={15} /> Original paper <ArrowUpRight size={14} />
              </a>
              <button className="action" onClick={() => startGeneration(true)} title="Regenerate lecture">
                <RefreshCw size={15} /> Rebuild
              </button>
            </div>
          </div>

          <p className="lx-narration-text">{chapter.narration}</p>

          {chapter.keyTakeaways?.length > 0 && (
            <div className="lx-takeaways">
              {chapter.keyTakeaways.map((t, i) => (
                <div key={i} className="lx-takeaway-item">
                  <CheckCircle2 size={14} /> <span>{t}</span>
                </div>
              ))}
            </div>
          )}

          {chapter.sources?.length > 0 && (
            <div className="lx-sources">
              <span className="eyebrow">Source references</span>
              <div className="lx-source-list">
                {chapter.sources.map((s, i) => (
                  <a key={i} href={url(paper, s.page)} target="_blank" rel="noreferrer" className="lx-source-chip">
                    <strong>p. {s.page}</strong> · {s.quote.slice(0, 95)}… <ArrowUpRight size={12} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {chapter.quiz && (
            <div className="lx-quiz">
              <span className="eyebrow">Quick understanding check</span>
              <b>{chapter.quiz.question}</b>
              <div className="lx-quiz-opts">
                {chapter.quiz.options.map((opt, idx) => {
                  const picked = quizPick === idx
                  const isCorrect = idx === chapter.quiz.answer
                  const cls = quizPick === null ? '' : isCorrect ? 'ok' : picked ? 'bad' : ''
                  return (
                    <button key={idx} type="button" className={cls} onClick={() => setQuizPick(idx)}>
                      {opt}
                    </button>
                  )
                })}
              </div>
              {quizPick !== null && (
                <small className="lx-quiz-exp">
                  {chapter.quiz.explanation} (p. {chapter.quiz.page})
                </small>
              )}
            </div>
          )}

          <div className="lx-verify-bar">
            <span><strong>{ver.totalPagesParsed || 1}</strong> pages parsed</span>
            <span><strong>{ver.equationsExtracted || 0}</strong> equations</span>
            <span><strong>{ver.metricsVerified || 0}</strong> verified numbers</span>
            <span><strong>{lecture.aiEnhanced ? 'AI + Extraction' : 'Source Extraction'}</strong></span>
            <span>Domain: <strong>{lecture.domainLabel}</strong></span>
          </div>
          {ver.warnings?.length > 0 && (
            <div className="lx-warnings">
              {ver.warnings.map((w, i) => (
                <small key={i}><AlertTriangle size={12} /> {w}</small>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right sidebar: 12-chapter syllabus */}
      <aside className="lx-sidebar" aria-label="Lecture chapters">
        <div className="lx-side-head">
          <h3>Course chapters</h3>
          <span className="lx-mono">{time(lecture.totalSeconds)}</span>
        </div>
        <div className="lx-ch-list">
          {chapters.map((ch, i) => {
            const done = completed.includes(i)
            const active = i === chIdx
            return (
              <button
                key={ch.id}
                type="button"
                className={`lx-ch-item ${active ? 'active' : ''} ${done ? 'done' : ''}`}
                onClick={() => goChapter(i)}
              >
                <span className="lx-ch-num">{done ? '✓' : String(i + 1).padStart(2, '0')}</span>
                <div className="lx-ch-info">
                  <strong>{ch.title}</strong>
                  <small>{ch.category} · {time(ch.duration)}</small>
                </div>
              </button>
            )
          })}
        </div>
      </aside>
    </div>
  )
}

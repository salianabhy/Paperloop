import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  LayoutGrid,
  PlayCircle,
  Image as ImageIcon,
  Network,
  FileCheck2,
  Sparkles,
  FileText,
  ArrowUpRight,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Blocks,
  Layers,
} from 'lucide-react'
import { url, time, standalone, request } from '../data'
import { buildClientLecture } from './clientLecture'
import LecturePlayer from './LecturePlayer'
import FigureExplorer from './FigureExplorer'
import MindMapView from './MindMapView'
import CheatSheetView from './CheatSheetView'
import FlashcardsView from './FlashcardsView'

export default function PaperWorkspace({ paper, notify, onAskAI, onBuild }) {
  const [subTab, setSubTab] = useState('lecture') // overview | lecture | figures | mindmap | cheatsheet | pdf
  const [status, setStatus] = useState('loading')
  const [progressPct, setProgressPct] = useState(0)
  const [stage, setStage] = useState('')
  const [errText, setErrText] = useState('')
  const [knowledge, setKnowledge] = useState(null)

  const [activeChIdx, setActiveChIdx] = useState(0)
  const [activeFigureId, setActiveFigureId] = useState(null)
  const pollRef = useRef(null)

  const startGeneration = useCallback(
    async (force = false) => {
      if (standalone) {
        setStatus('running')
        setProgressPct(45)
        setStage('Analyzing sections, equations, figures & building Mind Map…')
        setTimeout(() => {
          setKnowledge(buildClientLecture(paper))
          setStatus('ready')
          setProgressPct(100)
          setActiveChIdx(0)
        }, 280)
        return
      }
      try {
        setStatus('queued')
        setErrText('')
        setProgressPct(6)
        setStage('Queued for full paper analysis')
        const res = await request(`lectures/${paper.id}/generate`, 'POST', { force })
        if (res.status === 'ready' && res.lecture) {
          setKnowledge(res.lecture)
          setStatus('ready')
          setProgressPct(100)
        } else {
          setStatus(res.status || 'running')
          setProgressPct(res.progress || 12)
          setStage(res.stage || 'Parsing paper…')
        }
      } catch (e) {
        setStatus('error')
        setErrText(e.message || 'Could not start paper analysis.')
      }
    },
    [paper],
  )

  useEffect(() => {
    let active = true
    setActiveChIdx(0)
    setActiveFigureId(null)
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
          setKnowledge(res.lecture)
          setStatus('ready')
        } else if (res.status === 'running' || res.status === 'queued') {
          setStatus(res.status)
          setProgressPct(res.progress || 12)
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

  useEffect(() => {
    if (standalone || !['queued', 'running'].includes(status)) return
    pollRef.current = setInterval(async () => {
      try {
        const res = await request(`lectures/${paper.id}`)
        if (res.status === 'ready' && res.lecture) {
          clearInterval(pollRef.current)
          setKnowledge(res.lecture)
          setProgressPct(100)
          setStatus('ready')
        } else if (res.status === 'error') {
          clearInterval(pollRef.current)
          setStatus('error')
          setErrText(res.error || 'Analysis failed.')
        } else {
          setStatus(res.status || 'running')
          setProgressPct(res.progress || 20)
          setStage(res.stage || 'Working…')
        }
      } catch {}
    }, 850)
    return () => clearInterval(pollRef.current)
  }, [status, paper.id])

  const jumpToChapterId = (cid) => {
    const idx = (knowledge?.chapters || []).findIndex((c) => c.id === cid)
    if (idx >= 0) setActiveChIdx(idx)
    setSubTab('lecture')
  }

  if (status === 'loading' || status === 'queued' || status === 'running') {
    return (
      <div className="lx-gen-card">
        <div className="lx-gen-icon"><Sparkles size={22} /></div>
        <h2>Analyzing entire research paper</h2>
        <p>{stage || 'Extracting sections, figures, tables, equations, Mind Map, and Cheat Sheet…'}</p>
        <div className="lx-gen-bar"><i style={{ width: `${Math.max(8, progressPct)}%` }} /></div>
        <span className="lx-mono lx-gen-pct">{progressPct}%</span>
      </div>
    )
  }

  if (status === 'error' || !knowledge) {
    return (
      <div className="lx-gen-card">
        <div className="lx-gen-icon err"><AlertTriangle size={22} /></div>
        <h2>Paper analysis interrupted</h2>
        <p>{errText || 'An unexpected error occurred.'}</p>
        <button className="action primary" onClick={() => startGeneration(true)}>
          <RefreshCw size={15} /> Retry analysis
        </button>
      </div>
    )
  }

  const cov = knowledge.coverage || {}
  const ver = knowledge.verification || {}
  const figCount = knowledge.figures?.length || 0

  return (
    <div className="pw-shell">
      {/* Unified Learning Workspace Sub-Navigation */}
      <div className="pw-nav-bar">
        <div className="pw-tabs" role="tablist" aria-label="Paper learning modes">
          {[
            ['overview', 'Overview & Coverage', LayoutGrid],
            ['lecture', `Deep Lecture (${knowledge.chapterCount})`, PlayCircle],
            ['figures', `Figure Explorer (${figCount})`, ImageIcon],
            ['mindmap', 'Mind Map', Network],
            ['cheatsheet', 'Cheat Sheet', FileCheck2],
            ['flashcards', 'Flashcards', Layers],
            ['pdf', 'Original Paper', FileText],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              className={subTab === id ? 'on' : ''}
              onClick={() => setSubTab(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="pw-quick-actions">
          <button type="button" className="action" onClick={() => onAskAI?.(paper)}>
            <Sparkles size={14} /> Research AI
          </button>
          <button type="button" className="action" onClick={() => onBuild?.(paper, { kind: 'notebook' })}>
            Generate Notebook
          </button>
          <button type="button" className="action" onClick={() => onBuild?.(paper, { kind: 'reproduce' })}>
            Reproduce Experiment
          </button>
          <button type="button" className="action" onClick={() => onBuild?.(paper)}>
            <Blocks size={14} /> Paper2Build
          </button>
        </div>
      </div>

      {/* Mode 1: Overview & Document Coverage */}
      {subTab === 'overview' && (
        <div className="pw-overview">
          <div className="pw-hero-card">
            <div className="row between wrap">
              <div>
                <span className="eyebrow">{knowledge.domainLabel} · {ver.totalPagesParsed || 1} pages</span>
                <h2>{knowledge.title}</h2>
                <p>{paper.by} · {paper.venue} {paper.year}</p>
              </div>
              <div className="row wrap">
                <button type="button" className="action primary" onClick={() => setSubTab('lecture')}>
                  <PlayCircle size={15} /> Watch Lecture ({time(knowledge.totalSeconds)})
                </button>
                <button type="button" className="action" onClick={() => startGeneration(true)}>
                  <RefreshCw size={15} /> Re-analyze
                </button>
              </div>
            </div>
            <div className="pw-mode-pills">
              <span className="pw-mode-banner">
                <strong>AI Mode:</strong> {ver.aiMode}
              </span>
              <span className="pw-mode-banner">
                <strong>Extractor:</strong> <span className="lx-mono">{ver.extractor}</span>
              </span>
              {ver.needsOcr && (
                <span className="pw-mode-banner">Scanned PDF requires OCR</span>
              )}
            </div>
          </div>

          {/* Paper Coverage Panel */}
          <div className="pw-cov-card">
            <div className="row between wrap">
              <div>
                <span className="eyebrow">Paper Completeness & Verification</span>
                <h3>Document Coverage</h3>
              </div>
              <small>Click any extracted item to jump straight to its explanation</small>
            </div>
            <div className="pw-cov-grid">
              {[
                ['Sections explained', `${cov.sections?.explained || 0}/${cov.sections?.total || 0}`, cov.sections?.items || [], 'lecture'],
                ['Figures explained', `${cov.figures?.explained || 0}/${cov.figures?.total || 0}`, cov.figures?.items || [], 'figures'],
                ['Equations explained', `${cov.equations?.explained || 0}/${cov.equations?.total || 0}`, cov.equations?.items || [], 'lecture'],
                ['Tables analysed', `${cov.tables?.analysed || 0}/${cov.tables?.total || 0}`, cov.tables?.items || [], 'lecture'],
                ['Algorithms explained', `${cov.algorithms?.explained || 0}/${cov.algorithms?.total || 0}`, cov.algorithms?.items || [], 'lecture'],
                ['Appendices covered', `${cov.appendices?.covered || 0}/${cov.appendices?.total || 0}`, cov.appendices?.items || [], 'lecture'],
              ].map(([label, ratio, items, targetTab]) => (
                <div key={label} className="pw-cov-box">
                  <div className="pw-cov-top">
                    <span>{label}</span>
                    <strong className="lx-mono">{ratio}</strong>
                  </div>
                  <div className="pw-cov-items">
                    {items.length ? items.slice(0, 6).map((it, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (targetTab === 'figures' && it.id) {
                            setActiveFigureId(it.id)
                            setSubTab('figures')
                          } else if (it.chapterId) {
                            jumpToChapterId(it.chapterId)
                          }
                        }}
                      >
                        <CheckCircle2 size={12} />
                        <span>{it.label || it.heading}</span>
                        <small>p. {it.page}</small>
                      </button>
                    )) : <small className="pw-none">None detected in extracted text</small>}
                  </div>
                </div>
              ))}
            </div>

            {cov.gaps?.length > 0 && (
              <div className="pw-gaps">
                <span className="eyebrow">Flagged Extraction Gaps</span>
                {cov.gaps.map((g, i) => (
                  <div key={i} className="pw-gap-row">
                    <AlertTriangle size={14} />
                    <span>{g.message}</span>
                    <a className="cite" href={url(paper, g.page || 1)} target="_blank" rel="noreferrer">
                      Check PDF p. {g.page || 1} <ArrowUpRight size={12} />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 2: Deep Lecture */}
      {subTab === 'lecture' && (
        <LecturePlayer
          paper={paper}
          knowledge={knowledge}
          chIdx={activeChIdx}
          setChIdx={setActiveChIdx}
          notify={notify}
          onRebuild={() => startGeneration(true)}
          onOpenTab={(tab, figIdOrCtx) => {
            if (tab === 'code') {
              onBuild?.(paper, typeof figIdOrCtx === 'object' ? figIdOrCtx : { kind: 'equation' })
              return
            }
            if (figIdOrCtx) setActiveFigureId(figIdOrCtx)
            setSubTab(tab)
          }}
        />
      )}

      {/* Mode 3: Figure Explorer */}
      {subTab === 'figures' && (
        <FigureExplorer
          paper={paper}
          knowledge={knowledge}
          initialFigureId={activeFigureId}
          onJumpChapter={jumpToChapterId}
          onExploreCode={(ctx) => onBuild?.(paper, ctx)}
        />
      )}

      {/* Mode 4: Interactive Mind Map */}
      {subTab === 'mindmap' && (
        <MindMapView
          paper={paper}
          knowledge={knowledge}
          onJumpTimestamp={jumpToChapterId}
          onAskAI={(prompt) => onAskAI?.(paper, prompt)}
        />
      )}

      {/* Mode 5: Research Cheat Sheet */}
      {subTab === 'cheatsheet' && (
        <CheatSheetView
          paper={paper}
          knowledge={knowledge}
          notify={notify}
          onOpenCode={(ctx) => onBuild?.(paper, ctx)}
        />
      )}

      {/* Mode 6: Spaced-Repetition Flashcards */}
      {subTab === 'flashcards' && (
        <FlashcardsView paper={paper} knowledge={knowledge} />
      )}

      {/* Mode 6: Original Paper Viewer */}
      {subTab === 'pdf' && (
        <div className="pw-pdf-wrap">
          <div className="row between wrap" style={{ marginBottom: 12 }}>
            <div>
              <h3>{paper.title}</h3>
              <small>{ver.totalPagesParsed || 1} pages · Direct original document</small>
            </div>
            <a className="action primary" href={url(paper)} target="_blank" rel="noreferrer">
              Open in new tab <ArrowUpRight size={15} />
            </a>
          </div>
          <iframe
            title={`Original PDF: ${paper.title}`}
            src={url(paper)}
            className="pw-pdf-frame"
          />
        </div>
      )}
    </div>
  )
}

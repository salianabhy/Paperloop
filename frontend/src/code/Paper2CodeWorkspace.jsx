import React, { useEffect, useMemo, useState } from 'react'
import {
  Play,
  RotateCcw,
  Copy,
  Check,
  Download,
  Sparkles,
  FileCode2,
  Cpu,
  BookOpen,
  FlaskConical,
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react'
import { request, standalone, url } from '../data'
import {
  buildStandaloneBundle,
  buildStandaloneCodeItem,
} from './clientPaperToCode'
import { runInBrowserPython } from './pyodideRunner'
import './code.css'

const LEVELS = [
  ['beginner', 'Beginner'],
  ['intermediate', 'Intermediate'],
  ['advanced', 'Advanced'],
]

export default function Paper2CodeWorkspace({ paper, initialContext = null, onAskAI, notify }) {
  const [level, setLevel] = useState(initialContext?.level || 'intermediate')
  const [kind, setKind] = useState(initialContext?.kind || 'equation') // equation | architecture | notebook | reproduce
  const [itemId, setItemId] = useState(initialContext?.itemId || '')

  const [bundle, setBundle] = useState(null)
  const [activeData, setActiveData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)

  const [codeTab, setCodeTab] = useState('python') // python | pytorch | config
  const [editedCode, setEditedCode] = useState('')
  const [paramValues, setParamValues] = useState({})
  const [sandboxOut, setSandboxOut] = useState(null)
  const [highlightLines, setHighlightLines] = useState(null)
  const [copied, setCopied] = useState(false)

  // Apply deep-link context when user clicks "View Code", "Generate Notebook", etc.
  useEffect(() => {
    if (!initialContext) return
    if (initialContext.level) setLevel(initialContext.level)
    if (initialContext.kind) setKind(initialContext.kind)
    if (initialContext.itemId) setItemId(initialContext.itemId)
  }, [initialContext])

  // Load lightweight bundle (reuses PaperKnowledge, no PDF re-parse)
  useEffect(() => {
    let active = true
    setLoading(true)
    if (standalone) {
      const b = buildStandaloneBundle(paper, level)
      if (!active) return
      setBundle(b)
      if (!itemId && b.equations?.length) setItemId(b.equations[0].id)
      setLoading(false)
      return
    }
    request(`code/${paper.id}/bundle?level=${level}`)
      .then((b) => {
        if (!active) return
        setBundle(b)
        if (!itemId) {
          if (kind === 'equation' && b.equations?.length) setItemId(b.equations[0].id)
          else if (kind === 'architecture' && b.components?.length) setItemId(b.components[0].id)
          else if (kind === 'notebook' && b.algorithms?.length) setItemId(b.algorithms[0].id)
        }
      })
      .catch((err) => notify?.(err.message || 'Failed to load Paper-to-Code bundle'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [paper.id, level])

  // Fetch or generate specific item on demand (cached per paper + kind + itemId + level)
  useEffect(() => {
    if (!bundle) return
    let active = true
    if (kind === 'reproduce') {
      setActiveData(bundle.reproduction)
      setSandboxOut(null)
      return
    }
    setLoading(true)
    if (standalone) {
      const out = buildStandaloneCodeItem(paper, kind, itemId, level)
      if (!active) return
      setActiveData(out)
      setEditedCode(out.pythonCode || '')
      const initP = {}
      ;(out.params || []).forEach((p) => {
        initP[p.key] = p.value
      })
      setParamValues(initP)
      setSandboxOut(out.sandboxResult || null)
      setCodeTab('python')
      setHighlightLines(null)
      setLoading(false)
      return
    }
    request(`code/${paper.id}/generate`, 'POST', { kind, itemId: itemId || 'default', level })
      .then((out) => {
        if (!active) return
        setActiveData(out)
        setEditedCode(out.pythonCode || '')
        const initP = {}
        ;(out.params || []).forEach((p) => {
          initP[p.key] = p.value
        })
        setParamValues(initP)
        setSandboxOut(out.sandboxResult || null)
        setCodeTab('python')
        setHighlightLines(null)
      })
      .catch((err) => notify?.(err.message || 'Code generation failed'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [bundle, kind, itemId, level, paper.id])

  const displayedCode = useMemo(() => {
    if (codeTab === 'pytorch') return activeData?.pytorchCode || '# PyTorch reference not applicable for this view.'
    if (codeTab === 'config') return activeData?.configJson || '{}'
    return editedCode
  }, [codeTab, activeData, editedCode])

  const lines = useMemo(() => displayedCode.split('\n'), [displayedCode])

  const runCode = async (overrideParams = null) => {
    const pVals = overrideParams || paramValues
    setRunning(true)
    try {
      if (standalone) {
        const res = await runInBrowserPython(editedCode, pVals)
        setSandboxOut(res)
      } else {
        const res = await request('code/run', 'POST', { code: editedCode, params: pVals })
        setSandboxOut(res)
      }
    } catch (err) {
      setSandboxOut({
        ok: false,
        status: 'runtime_error',
        stdout: '',
        stderr: err.message || 'Execution failed',
        errorExplanation: 'Check syntax and parameter values before re-running.',
      })
    } finally {
      setRunning(false)
    }
  }

  const handleParamChange = (key, val) => {
    const next = { ...paramValues, [key]: val }
    setParamValues(next)
    runCode(next)
  }

  const resetCode = () => {
    if (!activeData) return
    setEditedCode(activeData.pythonCode || '')
    const initP = {}
    ;(activeData.params || []).forEach((p) => {
      initP[p.key] = p.value
    })
    setParamValues(initP)
    setSandboxOut(activeData.sandboxResult || null)
    setHighlightLines(null)
  }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(displayedCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {}
  }

  const downloadFile = (filename, content, mime = 'text/plain') => {
    const blob = new Blob([content], { type: mime })
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(href), 2000)
  }

  const verStatus = sandboxOut?.ok
    ? 'tested'
    : activeData?.verificationStatus || 'syntax_checked'

  return (
    <div className="p2c-shell">
      {/* Top Level & Provenance Bar */}
      <div className="p2c-topbar">
        <div className="row wrap gap">
          <strong>Paper-to-Code Studio</strong>
          <div className="p2c-levels" role="group" aria-label="Implementation level">
            {LEVELS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={level === id ? 'active' : ''}
                onClick={() => setLevel(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="p2c-meta-pills">
          <span className={`p2c-badge ${verStatus === 'tested' ? 'tested' : 'warn'}`}>
            {verStatus === 'tested' ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
            {verStatus === 'tested'
              ? 'Tested in Sandbox'
              : verStatus === 'unverified'
                ? 'Unverified Reproduction'
                : 'Syntax Checked'}
          </span>
          {activeData?.sourcePage && (
            <a className="cite" href={url(paper, activeData.sourcePage)} target="_blank" rel="noreferrer">
              PDF p. {activeData.sourcePage} <ArrowUpRight size={12} />
            </a>
          )}
          <span className="p2c-badge">
            {activeData?.aiMode || bundle?.aiMode || 'Deterministic'} · {bundle?.tokensUsed || 0} tok
          </span>
        </div>
      </div>

      {/* 3-Panel Responsive Layout */}
      <div className="p2c-grid">
        {/* LEFT: Paper Concepts & Architecture Navigation */}
        <aside className="p2c-panel">
          <h3>Paper Concepts</h3>

          <div className="p2c-group-title">1. Equations</div>
          <div className="p2c-nav-list">
            {(bundle?.equations?.length ? bundle.equations : [{ id: 'eq-core', number: '1', expression: 'Core Equation', page: 1 }]).map(
              (eq) => (
                <button
                  key={eq.id}
                  type="button"
                  className={`p2c-nav-item ${kind === 'equation' && (itemId === eq.id || (!itemId && eq === bundle?.equations?.[0])) ? 'active' : ''}`}
                  onClick={() => {
                    setKind('equation')
                    setItemId(eq.id)
                  }}
                >
                  <b>Eq. ({eq.number})</b>
                  <small className="lx-mono">{(eq.expression || '').slice(0, 48)}</small>
                </button>
              ),
            )}
          </div>

          <div className="p2c-group-title">2. Architecture Modules</div>
          <div className="p2c-arch-diagram">
            {(bundle?.components || []).map((c, idx) => (
              <React.Fragment key={c.id}>
                <button
                  type="button"
                  className={`p2c-arch-node ${kind === 'architecture' && itemId === c.id ? 'active' : ''}`}
                  onClick={() => {
                    setKind('architecture')
                    setItemId(c.id)
                  }}
                >
                  <span>{c.name}</span>
                  <small>{c.outShape}</small>
                </button>
                {idx < (bundle?.components?.length || 0) - 1 && <div className="p2c-arch-arrow">↓</div>}
              </React.Fragment>
            ))}
          </div>

          <div className="p2c-group-title">3. Algorithms &amp; Notebooks</div>
          <div className="p2c-nav-list">
            {(bundle?.algorithms?.length
              ? bundle.algorithms
              : [{ id: 'algo-core', number: '1', title: `${paper.short || 'Paper'} Procedure`, page: 1 }]
            ).map((al) => (
              <button
                key={al.id}
                type="button"
                className={`p2c-nav-item ${kind === 'notebook' && (itemId === al.id || !itemId) ? 'active' : ''}`}
                onClick={() => {
                  setKind('notebook')
                  setItemId(al.id)
                }}
              >
                <b>
                  <BookOpen size={12} /> {al.title}
                </b>
                <small>Executable .ipynb / .py (p. {al.page || 1})</small>
              </button>
            ))}
          </div>

          <div className="p2c-group-title">4. Reproduction</div>
          <button
            type="button"
            className={`p2c-nav-item ${kind === 'reproduce' ? 'active' : ''}`}
            onClick={() => setKind('reproduce')}
          >
            <b>
              <FlaskConical size={12} /> Experiment Reproduction Guide
            </b>
            <small>Datasets, hyperparams, checklist &amp; gaps</small>
          </button>
        </aside>

        {/* CENTER: Interactive Code Editor */}
        <section className="p2c-panel">
          {kind === 'reproduce' ? (
            <>
              <div className="p2c-editor-bar">
                <h3>Experiment Reproduction Roadmap</h3>
                <span className="p2c-badge warn">Author-reported vs Inferred</span>
              </div>
              <p className="cs-muted">{activeData?.provenanceNote}</p>

              <div className="p2c-group-title">Required Datasets</div>
              <ul className="cs-list">
                {(activeData?.datasets || []).map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>

              <div className="p2c-group-title">Environment &amp; Hardware</div>
              <div className="cs-nums">
                {(activeData?.dependencies || []).map((dep, i) => (
                  <span key={i} className="cs-num-pill lx-mono">{dep}</span>
                ))}
              </div>
              <p className="cs-muted">{activeData?.hardware}</p>

              {activeData?.hyperparameters?.length > 0 && (
                <>
                  <div className="p2c-group-title">Reported Hyperparameters &amp; Numbers</div>
                  <div className="cs-nums">
                    {activeData.hyperparameters.map((n, i) => (
                      <span key={i} className="cs-num-pill">
                        <strong>{n.value}</strong> {n.context}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className="p2c-editor-bar">
                <div className="p2c-tabs-sm">
                  <button type="button" className={codeTab === 'python' ? 'active' : ''} onClick={() => setCodeTab('python')}>
                    <FileCode2 size={12} /> Python (NumPy)
                  </button>
                  {activeData?.pytorchCode && (
                    <button type="button" className={codeTab === 'pytorch' ? 'active' : ''} onClick={() => setCodeTab('pytorch')}>
                      <Cpu size={12} /> PyTorch Ref
                    </button>
                  )}
                  {activeData?.configJson && (
                    <button type="button" className={codeTab === 'config' ? 'active' : ''} onClick={() => setCodeTab('config')}>
                      Config
                    </button>
                  )}
                </div>

                <div className="p2c-actions-row">
                  <button type="button" className="p2c-btn primary" disabled={running || loading || codeTab !== 'python'} onClick={() => runCode()}>
                    <Play size={12} /> {running ? 'Running…' : 'Run'}
                  </button>
                  <button type="button" className="p2c-btn" onClick={resetCode}>
                    <RotateCcw size={12} /> Reset
                  </button>
                  <button type="button" className="p2c-btn" onClick={copyCode}>
                    {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    className="p2c-btn"
                    onClick={() => downloadFile(`${paper.id}-${kind}.py`, displayedCode, 'text/x-python')}
                  >
                    <Download size={12} /> .py
                  </button>
                  {activeData?.ipynb && (
                    <button
                      type="button"
                      className="p2c-btn"
                      onClick={() =>
                        downloadFile(`${paper.id}-notebook.ipynb`, JSON.stringify(activeData.ipynb, null, 2), 'application/json')
                      }
                    >
                      <Download size={12} /> .ipynb
                    </button>
                  )}
                </div>
              </div>

              <div className="p2c-code-wrap">
                <div className="p2c-code-scroll">
                  <div className="p2c-gutter" aria-hidden="true">
                    {lines.map((_, idx) => {
                      const ln = idx + 1
                      const isHl = highlightLines && ln >= highlightLines[0] && ln <= highlightLines[1]
                      return (
                        <div key={ln} className={isHl ? 'hl' : ''}>
                          {ln}
                        </div>
                      )
                    })}
                  </div>
                  <textarea
                    className="p2c-textarea"
                    value={displayedCode}
                    readOnly={codeTab !== 'python'}
                    onChange={(e) => setEditedCode(e.target.value)}
                    spellCheck={false}
                    aria-label="Paper-to-Code Python Editor"
                  />
                </div>
              </div>

              {activeData?.params?.length > 0 && (
                <div className="p2c-params">
                  {activeData.params.map((prm) => (
                    <label key={prm.key} className="p2c-param">
                      <span>
                        {prm.label}: <strong>{paramValues[prm.key] ?? prm.value}</strong>
                      </span>
                      <input
                        type="range"
                        min={prm.min}
                        max={prm.max}
                        step={prm.step}
                        value={paramValues[prm.key] ?? prm.value}
                        onChange={(e) => handleParamChange(prm.key, Number(e.target.value))}
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className="row between wrap">
                <small className="cs-muted">{activeData?.provenanceNote}</small>
                {onAskAI && (
                  <button
                    type="button"
                    className="p2c-btn"
                    onClick={() =>
                      onAskAI(
                        paper,
                        `Explain this ${kind} implementation (${level} level) for "${paper.title}":\n\n${displayedCode.slice(0, 900)}`,
                      )
                    }
                  >
                    <Sparkles size={12} /> Explain This Code
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        {/* RIGHT: Explanation, Math & Execution Results */}
        <aside className="p2c-panel">
          {kind === 'reproduce' ? (
            <>
              <h3>Reproducibility Checklist &amp; Gaps</h3>
              <div className="p2c-checklist">
                {(activeData?.checklist || []).map((c, i) => (
                  <div key={i} className="p2c-check-row">
                    <span>{c.item}</span>
                    <span className={`p2c-tag ${c.tag.split(' ')[0]}`}>{c.tag}</span>
                  </div>
                ))}
              </div>

              {activeData?.tables?.length > 0 && (
                <>
                  <div className="p2c-group-title">Extracted Benchmark Table</div>
                  <div className="lx-table-wrap">
                    <table className="lx-table">
                      <thead>
                        <tr>
                          {(activeData.tables[0].headers || []).map((h, i) => (
                            <th key={i}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(activeData.tables[0].rows || []).slice(0, 6).map((r, ri) => (
                          <tr key={ri}>
                            {r.map((cell, ci) => (
                              <td key={ci}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {activeData?.missingDetails?.length > 0 && (
                <>
                  <div className="p2c-group-title">Missing Implementation Details</div>
                  <div className="pw-gaps">
                    {activeData.missingDetails.map((m, i) => (
                      <div key={i} className="pw-gap-row">{m}</div>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <h3>Math, Intuition &amp; Sandbox Output</h3>

              {activeData?.equation && (
                <>
                  <div className="p2c-formula-box">{activeData.equation.expression}</div>
                  <p className="cs-muted">{activeData.intuition || activeData.levelNote}</p>
                </>
              )}

              {activeData?.selectedComponent && (
                <div className="mm-block">
                  <strong>{activeData.selectedComponent.name}</strong>
                  <p className="cs-muted">{activeData.selectedComponent.role}</p>
                  <small className="lx-mono">
                    {activeData.selectedComponent.inShape} → {activeData.selectedComponent.outShape}
                  </small>
                </div>
              )}

              {activeData?.variables?.length > 0 && (
                <div className="p2c-shapes">
                  {activeData.variables.map((v, i) => (
                    <span key={i} className="p2c-shape-chip">
                      <strong>{v.symbol}</strong>: {v.meaning}
                    </span>
                  ))}
                </div>
              )}

              {activeData?.lineMap?.length > 0 && (
                <>
                  <div className="p2c-group-title">Formula ↔ Code Line Sync (click to highlight)</div>
                  <div className="p2c-linemap">
                    {activeData.lineMap.map((m, i) => {
                      const isSel = highlightLines && highlightLines[0] === m.lines[0]
                      return (
                        <button
                          key={i}
                          type="button"
                          className={`p2c-map-row ${isSel ? 'active' : ''}`}
                          onClick={() => {
                            setCodeTab('python')
                            setHighlightLines(m.lines)
                          }}
                        >
                          <b>
                            {m.term} <small>(lines {m.lines[0]}–{m.lines[1]})</small>
                          </b>
                          <span>{m.note}</span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              {sandboxOut?.result?.shapes?.length > 0 && (
                <>
                  <div className="p2c-group-title">Tensor Shapes</div>
                  <div className="p2c-shapes">
                    {sandboxOut.result.shapes.map((s, i) => (
                      <span key={i} className="p2c-shape-chip">
                        {s.name}: ({(s.shape || []).join(', ')})
                      </span>
                    ))}
                  </div>
                </>
              )}

              {sandboxOut?.result?.steps?.length > 0 && (
                <>
                  <div className="p2c-group-title">Step-by-Step Numerical Trace</div>
                  <div className="p2c-checklist">
                    {sandboxOut.result.steps.map((st, i) => (
                      <div key={i} className="p2c-check-row">
                        <span>{st.step}</span>
                        <code className="lx-mono">{st.value}</code>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {sandboxOut?.result?.chart && (
                <div className="p2c-chart-box">
                  <strong>{sandboxOut.result.chart.title}</strong>
                  {sandboxOut.result.chart.type === 'heatmap' && sandboxOut.result.chart.matrix && (
                    <div
                      className="p2c-heatmap"
                      style={{
                        gridTemplateColumns: `repeat(${sandboxOut.result.chart.matrix[0]?.length || 4}, minmax(0, 1fr))`,
                      }}
                    >
                      {sandboxOut.result.chart.matrix.flat().map((val, idx) => {
                        const alpha = Math.min(0.9, Math.max(0.12, Math.abs(Number(val) || 0)))
                        return (
                          <div
                            key={idx}
                            className="p2c-cell"
                            style={{ background: `rgba(255, 103, 25, ${alpha})` }}
                          >
                            {val}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {sandboxOut.result.chart.type === 'bars' && sandboxOut.result.chart.values && (
                    <div className="p2c-checklist" style={{ marginTop: 8 }}>
                      {sandboxOut.result.chart.values.map((v, idx) => {
                        const maxV = Math.max(0.01, ...sandboxOut.result.chart.values.map((x) => Math.abs(Number(x) || 0)))
                        const pct = Math.min(100, Math.round((Math.abs(Number(v) || 0) / maxV) * 100))
                        return (
                          <div key={idx} className="p2c-check-row">
                            <span>{sandboxOut.result.chart.labels?.[idx] || idx}</span>
                            <div style={{ flex: 1, height: 8, background: '#e5e5e5', borderRadius: 99, overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: '#ff6719' }} />
                            </div>
                            <code className="lx-mono">{v}</code>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeData?.consistencyChecks?.length > 0 && (
                <>
                  <div className="p2c-group-title">Verified vs. Illustrative Consistency</div>
                  <div className="p2c-checklist">
                    {activeData.consistencyChecks.map((ck, i) => (
                      <div key={i} className="p2c-check-row">
                        <span>{ck.label}: <code className="lx-mono">{ck.value}</code></span>
                        <span className={`p2c-tag ${ck.status.split(' ')[0]}`}>{ck.status}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="p2c-group-title">
                Output Console {sandboxOut?.executionMs != null ? `(${sandboxOut.executionMs} ms${sandboxOut.runner ? ` · ${sandboxOut.runner}` : ''})` : ''}
              </div>
              <pre className={`p2c-console ${sandboxOut && !sandboxOut.ok ? 'err' : ''}`}>
                {sandboxOut
                  ? sandboxOut.ok
                    ? sandboxOut.stdout || 'Execution completed cleanly.'
                    : `${sandboxOut.stderr}\n\nHint: ${sandboxOut.errorExplanation || ''}`
                  : 'Click Run to execute inside isolated Python sandbox.'}
              </pre>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

import React, { useState } from 'react'
import { Copy, Check, Download, Printer, ArrowUpRight } from 'lucide-react'
import { url } from '../data'

export default function CheatSheetView({ paper, knowledge, notify, onOpenCode }) {
  const cs = knowledge?.cheatSheet
  const [mode, setMode] = useState('quick') // quick | detailed
  const [copiedKey, setCopiedKey] = useState('')

  if (!cs) return null

  const copySection = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      notify?.('Section copied to clipboard')
      setTimeout(() => setCopiedKey(''), 1800)
    } catch {}
  }

  const exportMarkdown = () => {
    const lines = [
      `# ${cs.atAGlance.title} — Research Cheat Sheet`,
      `**Authors:** ${cs.atAGlance.authors} (${cs.atAGlance.year}) · **Domain:** ${cs.atAGlance.domain}`,
      '',
      `## 01. Paper at a Glance\n${cs.atAGlance.summary}`,
      `## 02. Problem Statement\n${cs.problemStatement.problem}\n\nWhy it matters: ${cs.problemStatement.whyItMatters}`,
      `## 03. Core Innovation\n${cs.coreInnovation.contribution}`,
      `## 04. Architecture Overview\nWorkflow: ${cs.architectureOverview.workflow}\n${cs.architectureOverview.summary}`,
      `## 05. Formula Sheet`,
      ...(cs.formulaSheet || []).map((f) => `- Eq (${f.number}): \`${f.expression}\` — ${f.intuition} (p. ${f.page})`),
      `## 06. Key Takeaways`,
      ...(cs.keyTakeaways || []).map((t) => `- ${t}`),
      `## 07. Interview & Viva Prep`,
      ...(cs.interviewViva || []).map((v) => `- **${v.level}: ${v.q}**\n  ${v.a}`),
    ].join('\n\n')
    const blob = new Blob([lines], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${paper.id}-cheat-sheet.md`
    a.click()
  }

  return (
    <div className="cs-shell">
      <div className="cs-toolbar">
        <div className="fe-modes">
          <button type="button" className={mode === 'quick' ? 'on' : ''} onClick={() => setMode('quick')}>
            1-Page Quick Revision
          </button>
          <button type="button" className={mode === 'detailed' ? 'on' : ''} onClick={() => setMode('detailed')}>
            Detailed Revision Notes
          </button>
        </div>
        <div className="row wrap">
          <button type="button" className="action" onClick={exportMarkdown}>
            <Download size={14} /> Export Markdown
          </button>
          <button type="button" className="action primary" onClick={() => window.print()}>
            <Printer size={14} /> Print / Save PDF
          </button>
        </div>
      </div>

      <div className="cs-grid">
        <section className="cs-card">
          <div className="cs-head">
            <span className="eyebrow">01 · Paper at a Glance</span>
            <button type="button" className="cs-copy" onClick={() => copySection('01', cs.atAGlance.summary)}>
              {copiedKey === '01' ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <h3>{cs.atAGlance.title}</h3>
          <small>{cs.atAGlance.authors} · {cs.atAGlance.venue} {cs.atAGlance.year} · {cs.atAGlance.domain}</small>
          <p>{cs.atAGlance.summary}</p>
          <a className="cite" href={url(paper, cs.atAGlance.page)} target="_blank" rel="noreferrer">
            p. {cs.atAGlance.page} <ArrowUpRight size={12} />
          </a>
        </section>

        <section className="cs-card">
          <div className="cs-head">
            <span className="eyebrow">02 · Problem Statement</span>
            <button type="button" className="cs-copy" onClick={() => copySection('02', cs.problemStatement.problem)}>
              {copiedKey === '02' ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <p>{cs.problemStatement.problem}</p>
          {mode === 'detailed' &&
            cs.problemStatement.whyItMatters &&
            cs.problemStatement.whyItMatters !== cs.problemStatement.problem && (
              <p className="cs-muted">{cs.problemStatement.whyItMatters}</p>
            )}
        </section>

        <section className="cs-card">
          <div className="cs-head">
            <span className="eyebrow">03 · Core Innovation</span>
            <button type="button" className="cs-copy" onClick={() => copySection('03', cs.coreInnovation.contribution)}>
              {copiedKey === '03' ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <p>{cs.coreInnovation.contribution}</p>
          <small>{cs.coreInnovation.differentiator}</small>
        </section>

        <section className="cs-card">
          <div className="cs-head">
            <span className="eyebrow">04 · Architecture Overview</span>
            <button type="button" className="cs-copy" onClick={() => copySection('04', cs.architectureOverview.workflow)}>
              {copiedKey === '04' ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <div className="cs-flow-pill lx-mono">{cs.architectureOverview.workflow}</div>
          {mode === 'detailed' && <p>{cs.architectureOverview.summary}</p>}
        </section>

        <section className="cs-card cs-wide">
          <div className="cs-head">
            <span className="eyebrow">05 · Mathematical Formula Sheet</span>
          </div>
          {cs.formulaSheet?.length ? (
            <div className="cs-formulas">
              {cs.formulaSheet.map((f, i) => (
                <div key={i} className="cs-formula-row">
                  <div className="row between wrap">
                    <strong className="lx-mono">Eq. ({f.number}): {f.expression}</strong>
                    <div className="row gap">
                      {onOpenCode && (
                        <button
                          type="button"
                          className="cs-copy"
                          onClick={() => onOpenCode({ kind: 'equation', itemId: f.id || 'default' })}
                        >
                          View Code
                        </button>
                      )}
                      <a className="cite" href={url(paper, f.page)} target="_blank" rel="noreferrer">p. {f.page} <ArrowUpRight size={12} /></a>
                    </div>
                  </div>
                  <p>{f.intuition}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="cs-muted">No formal equations extracted automatically; check the PDF methods section.</p>
          )}
        </section>

        <section className="cs-card">
          <div className="cs-head"><span className="eyebrow">06 & 07 · Important Numbers & Results</span></div>
          <div className="cs-nums">
            {(cs.importantNumbers?.metrics || []).slice(0, 6).map((m, i) => (
              <div key={i} className="cs-num-pill">
                <strong className="lx-mono">{m.display}</strong>
                <span>{m.label} · p. {m.page}</span>
              </div>
            ))}
          </div>
          {cs.resultsComparisons?.baselines?.length > 0 && (
            <small>Baselines: {cs.resultsComparisons.baselines.join(', ')}</small>
          )}
        </section>

        <section className="cs-card">
          <div className="cs-head"><span className="eyebrow">08 & 09 · Terminology, Strengths & Limitations</span></div>
          <div className="cs-terms">
            {(cs.terminology || []).slice(0, 6).map((t, i) => (
              <span key={i} className="sx-tag">{t.term}</span>
            ))}
          </div>
          <p><strong>Strength:</strong> {cs.strengthsLimitations?.strengths?.[0]?.text?.slice(0, 140)}</p>
          <p><strong>Limitation:</strong> {cs.strengthsLimitations?.limitations?.[0]?.text?.slice(0, 140)}</p>
        </section>

        <section className="cs-card cs-wide">
          <div className="cs-head">
            <span className="eyebrow">10 · Key Takeaways</span>
            <button type="button" className="cs-copy" onClick={() => copySection('10', (cs.keyTakeaways || []).join('\n'))}>
              {copiedKey === '10' ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <ul className="cs-list">
            {(cs.keyTakeaways || []).map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </section>

        {mode === 'detailed' && (
          <section className="cs-card cs-wide">
            <div className="cs-head"><span className="eyebrow">11 · Interview & Viva Preparation</span></div>
            <div className="cs-viva">
              {(cs.interviewViva || []).map((v, i) => (
                <div key={i} className="cs-viva-item">
                  <span className="sx-tag accent">{v.level}</span>
                  <strong>{v.q}</strong>
                  <p>{v.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

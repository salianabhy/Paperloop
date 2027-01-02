import React, { useMemo, useState } from 'react'
import { RotateCw, CheckCircle2, HelpCircle, ArrowLeft, ArrowRight } from 'lucide-react'

const STORAGE_KEY = 'paperloop.flashcards.v1'

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

export default function FlashcardsView({ paper, knowledge }) {
  const cards = useMemo(() => {
    const out = []
    const cs = knowledge?.cheatSheet || {}
    ;(knowledge?.equations || []).slice(0, 6).forEach((eq) => {
      out.push({
        id: `fc-eq-${eq.id}`,
        category: `Equation (${eq.number}) · p. ${eq.page}`,
        front: eq.expression,
        back: eq.levels?.beginner || eq.purpose || 'Core mathematical formulation.',
      })
    })
    ;(cs.terminology || []).slice(0, 6).forEach((t, i) => {
      out.push({
        id: `fc-term-${i}`,
        category: 'Terminology',
        front: t.term,
        back: t.definition,
      })
    })
    ;(cs.interviewViva || []).slice(0, 5).forEach((q, i) => {
      out.push({
        id: `fc-viva-${i}`,
        category: 'Viva / Concept Check',
        front: q.question,
        back: q.answer,
      })
    })
    ;(cs.keyTakeaways || []).slice(0, 4).forEach((k, i) => {
      out.push({
        id: `fc-tk-${i}`,
        category: 'Key Takeaway',
        front: `Key insight #${i + 1} from ${knowledge?.short || paper.short}`,
        back: k,
      })
    })
    return out
  }, [knowledge, paper.short])

  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [ratings, setRatings] = useState(() => loadProgress())

  if (!cards.length) {
    return <div className="lx-empty-panel">No flashcards generated for this paper yet.</div>
  }

  const card = cards[idx % cards.length]
  const paperKey = `${paper.id}:${card.id}`
  const currentRating = ratings[paperKey]

  const rateCard = (rating) => {
    const next = { ...ratings, [paperKey]: rating }
    setRatings(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    setFlipped(false)
    setIdx((i) => (i + 1) % cards.length)
  }

  const masteredCount = cards.filter((c) => ratings[`${paper.id}:${c.id}`] === 'easy').length

  return (
    <div className="cs-shell">
      <div className="cs-toolbar">
        <div className="row wrap gap">
          <strong>Spaced-Repetition Flashcards</strong>
          <span className="p2c-badge tested">
            <CheckCircle2 size={13} /> {masteredCount} / {cards.length} Mastered
          </span>
        </div>
        <div className="row gap">
          <button
            type="button"
            onClick={() => {
              setFlipped(false)
              setIdx((i) => (i - 1 + cards.length) % cards.length)
            }}
          >
            <ArrowLeft size={14} /> Prev
          </button>
          <span className="lx-mono" style={{ fontSize: 12 }}>
            {idx + 1} / {cards.length}
          </span>
          <button
            type="button"
            onClick={() => {
              setFlipped(false)
              setIdx((i) => (i + 1) % cards.length)
            }}
          >
            Next <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setFlipped((f) => !f)}
        className="cs-card"
        style={{
          minHeight: 240,
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          cursor: 'pointer',
          padding: '28px 24px',
        }}
      >
        <span className="eyebrow">
          {card.category} {currentRating ? `· Last: ${currentRating}` : ''}
        </span>
        <h3 style={{ fontSize: 20, maxWidth: 680, lineHeight: 1.45, margin: '8px 0' }}>
          {flipped ? card.back : card.front}
        </h3>
        <small className="cs-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <RotateCw size={13} /> {flipped ? 'Click to flip back to prompt' : 'Click or press Space to reveal answer'}
        </small>
      </div>

      <div className="row wrap" style={{ justifyContent: 'center', gap: 10 }}>
        <button type="button" className="p2c-btn" onClick={() => rateCard('again')}>
          <HelpCircle size={13} /> Review Again
        </button>
        <button type="button" className="p2c-btn" onClick={() => rateCard('good')}>
          Good
        </button>
        <button type="button" className="p2c-btn primary" onClick={() => rateCard('easy')}>
          <CheckCircle2 size={13} /> Mastered (Easy)
        </button>
      </div>
    </div>
  )
}

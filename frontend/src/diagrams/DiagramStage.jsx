import React from 'react'
import { AttentionScene } from './AttentionScenes'
import { CuratedScene } from './CuratedScenes'
import { DynamicScene } from './DynamicScenes'
import './styles.css'

const CURATED_IDS = new Set([
  'attention',
  'nerf',
  'diffusion',
  'vit',
  'bert',
  'robot',
  'rag',
  'resnet',
])

function CaptionLine({ text, charIndex }) {
  if (charIndex == null || charIndex < 0) return text
  const words = text.split(/(\s+)/)
  let pos = 0
  return words.map((part, idx) => {
    const start = pos
    pos += part.length
    if (/^\s+$/.test(part)) return part
    const isCurrent = charIndex >= start && charIndex < pos
    return isCurrent ? (
      <mark key={idx} className="dx-word-active">
        {part}
      </mark>
    ) : (
      part
    )
  })
}

export default function DiagramStage({
  paper,
  slideIndex,
  slide,
  progress,
  cc,
  spokenChar,
  pausedToExplore,
}) {
  let content = null

  if (slide?.scene) {
    content = <DynamicScene scene={slide.scene} progress={progress} paper={paper} />
  } else if (paper?.id === 'attention') {
    content = <AttentionScene slideIndex={slideIndex} progress={progress} />
  } else if (CURATED_IDS.has(paper?.id)) {
    content = <CuratedScene paperId={paper.id} slideIndex={slideIndex} progress={progress} />
  }

  if (!content) return null

  return (
    <div className="dx-stage" key={`${paper.id}-${slideIndex}`}>
      <div className="dx-counter">
        {String(slideIndex + 1).padStart(2, '0')} / {String(paper.slides.length).padStart(2, '0')}
      </div>
      {pausedToExplore && <div className="dx-explore-pill">Paused to explore</div>}
      {content}
      {cc && slide?.caption && (
        <div className="dx-caption-bar">
          <CaptionLine text={slide.caption} charIndex={spokenChar} />
        </div>
      )}
    </div>
  )
}

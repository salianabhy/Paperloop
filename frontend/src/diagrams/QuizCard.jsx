import React, { useState } from 'react'
import { Check, RotateCcw, SkipForward } from 'lucide-react'

const QUIZZES = {
  attention: {
    q: 'Why does the Transformer decoder mask future tokens with −∞?',
    options: [
      'To save GPU memory',
      'To prevent peeking ahead at words it has not predicted yet',
      'To replace positional encoding',
    ],
    answer: 1,
    why: 'Setting future scores to −∞ makes their softmax weight 0, enforcing left-to-right prediction during training.',
  },
  nerf: {
    q: 'What does NeRF predict at each sampled 3D point and viewing angle?',
    options: [
      'A triangle mesh and surface normal',
      'Density σ and view-dependent RGB color',
      'Camera intrinsics and focal length',
    ],
    answer: 1,
    why: 'Volume rendering integrates density and color along each camera ray to synthesize novel viewpoints.',
  },
  diffusion: {
    q: 'What is the U-Net trained to predict inside DDPM?',
    options: [
      'The noise ε that was added at timestep t',
      'The exact pixel histogram of the dataset',
      'A binary real-or-fake score',
    ],
    answer: 0,
    why: 'Predicting and subtracting tiny slices of noise lets DDPM reverse static back into a clean image.',
  },
  vit: {
    q: 'When does Vision Transformer typically pull ahead of strong CNNs?',
    options: [
      'On very small datasets under 10k images',
      'Once pretrained on massive datasets (e.g. JFT-300M)',
      'Only when images are grayscale',
    ],
    answer: 1,
    why: 'Without convolutional spatial priors, ViT shines once large-scale pretraining teaches global patch structure.',
  },
  bert: {
    q: 'What lets BERT disambiguate “bank” in “sat by the bank near the river”?',
    options: [
      'Reading tokens from both left and right simultaneously',
      'Training only on financial corpora',
      'Increasing batch size without masking',
    ],
    answer: 0,
    why: 'Bidirectional masked language modeling attends to both earlier and later context tokens at once.',
  },
  robot: {
    q: 'Why did RT-1 compress 6 camera frames into 48 tokens with TokenLearner?',
    options: [
      'To improve color saturation',
      'To keep real-time Transformer control fast enough',
      'To remove the language instruction',
    ],
    answer: 1,
    why: 'Fewer visual tokens dramatically cut attention cost so the robot updates actions smoothly in real time.',
  },
  rag: {
    q: 'How does RAG-Token differ from RAG-Sequence?',
    options: [
      'RAG-Token can switch retrieved documents between generated words',
      'RAG-Token uses zero external documents',
      'RAG-Token only works for images',
    ],
    answer: 0,
    why: 'RAG-Sequence sticks to one passage per full answer, while RAG-Token marginalizes across passages per token.',
  },
  resnet: {
    q: 'If a stack of layers already has the optimal input x, what should F(x) learn?',
    options: ['A large random matrix', 'Zero (so output F(x) + x = x)', 'The inverse of x'],
    answer: 1,
    why: 'Learning zero correction along a skip shortcut is far easier than fitting an identity mapping directly.',
  },
}

export default function QuizCard({ paper, onReplay, onNext, hasNext, onMaster }) {
  const quiz = QUIZZES[paper?.id]
  const [picked, setPicked] = useState(null)

  if (!quiz) {
    return (
      <div className="dx-stage">
        <div className="dx-card dx-dark" style={{ justifyContent: 'center', alignItems: 'center', gap: 14, textAlign: 'center' }}>
          <div className="dx-title">Explainer complete</div>
          <div className="dx-sub">Open Research AI to ask questions or jump to a specific page citation.</div>
          <div className="dx-controls" style={{ justifyContent: 'center' }}>
            <button type="button" className="dx-btn active" onClick={onReplay}>
              <RotateCcw size={12} /> Replay
            </button>
            {hasNext && (
              <button type="button" className="dx-btn" onClick={onNext}>
                <SkipForward size={12} /> Next paper
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const right = picked === quiz.answer
  return (
    <div className="dx-stage">
      <div className="dx-card dx-dark" style={{ gap: 10 }}>
        <div className="dx-head">
          <div>
            <div className="dx-title">Quick Check · {paper.short}</div>
            <div className="dx-sub">{quiz.q}</div>
          </div>
          <span className="dx-badge dx-lime">1 question</span>
        </div>
        <div className="dx-body" style={{ display: 'grid', gap: 7 }}>
          {quiz.options.map((opt, i) => {
            const chosen = picked === i
            const cls =
              picked === null
                ? ''
                : i === quiz.answer
                  ? 'ok'
                  : chosen
                    ? 'bad'
                    : ''
            return (
              <button
                key={i}
                type="button"
                className={`dx-matrix-row ${cls}`}
                style={{ gridTemplateColumns: '1fr auto', textAlign: 'left', color: '#f1f5f9' }}
                onClick={() => {
                  setPicked(i)
                  if (i === quiz.answer) onMaster?.(paper.id)
                }}
              >
                <span>{opt}</span>
                <span style={{ fontWeight: 700, color: i === quiz.answer && picked !== null ? '#6ee7b7' : chosen ? '#fca5a5' : '#94a3b8' }}>
                  {picked !== null && i === quiz.answer ? <Check size={14} /> : chosen ? '×' : ''}
                </span>
              </button>
            )
          })}
          {picked !== null && (
            <div style={{ fontSize: 'clamp(8.5px,1.2cqw,11.5px)', color: right ? '#6ee7b7' : '#fcd34d', marginTop: 2 }}>
              <b>{right ? 'Spot on!' : 'Close!'}</b> {quiz.why}
            </div>
          )}
        </div>
        <div className="dx-foot">
          <span className="dx-hint">Click an answer to verify what you learned</span>
          <div className="dx-controls">
            <button type="button" className="dx-btn" onClick={onReplay}>
              <RotateCcw size={11} /> Replay
            </button>
            {hasNext && (
              <button type="button" className="dx-btn active" onClick={onNext}>
                Next <SkipForward size={11} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

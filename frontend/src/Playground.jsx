import React, { useState } from 'react'
import { Download } from 'lucide-react'

export function download(name, text) {
  const uri = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = uri
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(uri), 2000)
}

export function projectFile(p, plan, done) {
  const text = [
    '# ' + plan.title,
    '',
    plan.description,
    '',
    'Inspired by *' + p.title + '*',
    p.private ? 'Private PDF' : 'https://arxiv.org/abs/' + p.arxiv,
    '',
    '## Tools',
    '',
    plan.stack.join(' · '),
    '',
    '## Dataset',
    '',
    plan.dataset,
    '',
    '## Roadmap',
    '',
    ...plan.steps.map((s, i) => '- [' + (done.includes(i) ? 'x' : ' ') + '] ' + s),
    '',
    plan.repo || '',
  ].join('\n')
  download(plan.title.replace(/[^a-z0-9]+/gi, '-').slice(0, 56) + '.md', text)
}

// Small, manually chosen vectors for a transparent attention calculation.
const tokens = ['The', 'robot', 'lifted', 'a', 'cup', 'because', 'it', 'was', 'empty']
const embeddings = [
  [0.2, 0.1, 0.1, 0],
  [1, 0, 0.2, 0.5],
  [0.1, 0.1, 1, 0],
  [0.2, 0.1, 0.1, 0],
  [0, 1.7, 0, 1],
  [0, 0, 0.1, 0.2],
  [0.15, 1.5, 0.2, 0.1],
  [0.1, 0.1, 0.4, 0],
  [0, 1, 0.3, 0.7],
]
const program = `"""Toy attention lab. Install streamlit and torch, then run streamlit run attention.py"""
import streamlit as st
import torch

tokens = ${JSON.stringify(tokens)}
x = torch.tensor(${JSON.stringify(embeddings)}, dtype=torch.float32)
st.title("Attention visualizer")
st.caption("Illustrative vectors chosen by hand. These are not trained model weights.")
token = st.selectbox("Query token", tokens, index=6)
temperature = st.slider("Temperature", 0.2, 2.0, 1.0, 0.05)
scores = x @ x.T / (x.shape[1] ** 0.5)
weights = torch.softmax(scores / temperature, dim=-1)
assert torch.allclose(weights.sum(dim=-1), torch.ones(len(tokens)))
row = weights[tokens.index(token)]
st.bar_chart({"token": tokens, "weight": row.tolist()}, x="token", y="weight")
st.write("Row sum", float(row.sum()))
st.write("Weighted value vector", (row @ x).tolist())
st.caption("Try a different vector for 'it' and compare the weights.")
`
export default function Playground() {
  const [q, pick] = useState(6),
    [t, temp] = useState(1)
  const scores = embeddings.map(
    (v) => v.reduce((a, b, i) => a + b * embeddings[q][i], 0) / Math.sqrt(v.length) / t,
  )
  const exps = scores.map((s) => Math.exp(s - Math.max(...scores)))
  const weights = exps.map((x) => x / exps.reduce((a, b) => a + b))
  return (
    <div className="playground">
      <p>
        Select a query word. Each bar shows how much weight that word gives to another token. These
        are hand-picked vectors for a teaching example.
      </p>
      <div className="tokenRow">
        {tokens.map((s, i) => (
          <button key={s} aria-pressed={q === i} onClick={() => pick(i)}>
            {s}
          </button>
        ))}
      </div>
      <div className="row between">
        <label htmlFor="temperature">Temperature</label>
        <b>{t.toFixed(2)}</b>
      </div>
      <input
        type="range"
        min=".2"
        max="2"
        step=".05"
        id="temperature"
        value={t}
        onChange={(e) => temp(+e.target.value)}
      />
      {weights.map((w, i) => (
        <button className="weight" onClick={() => pick(i)} key={i}>
          <b>{tokens[i]}</b>
          <div>
            <i style={{ width: w * 100 + '%' }} />
          </div>
          <span>{(100 * w).toFixed(1)}%</span>
        </button>
      ))}
      <p>
        Row sum · {weights.reduce((a, b) => a + b).toFixed(3)}. Lower temperatures concentrate the
        weights on larger dot products.
      </p>
      <button className="action primary" onClick={() => download('attention.py', program)}>
        <Download />
        Download Python starter
      </button>
      <p>
        Install PyTorch and Streamlit, then run <code>streamlit run attention.py</code>.
      </p>
    </div>
  )
}

import React from 'react'

// Crisp zero-bloat typeset math helpers (stacked fractions, norms, softmax)
// Styled after academic dark-card diagrams (no heavy external font bundles needed).

export function Frac({ num, den, sign = '' }) {
  return (
    <span className="dx-math-frac">
      {sign && <span className="dx-math-sign">{sign}</span>}
      <span className="dx-math-stack">
        <span className="dx-math-num">{num}</span>
        <span className="dx-math-bar" />
        <span className="dx-math-den">{den}</span>
      </span>
    </span>
  )
}

export function Formula({ children }) {
  return <span className="dx-formula">{children}</span>
}

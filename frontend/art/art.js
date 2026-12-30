// Artwork generated from analytic curves. Normalized drawing surface 1000 × 562.
function draw(canvas, id, seed = 93) {
  const c = canvas.getContext('2d'),
    { width: w, height: h } = canvas,
    tau = Math.PI * 2,
    { sin, cos, pow, abs, exp } = Math
  let r = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296,
    gauss = () => r() + r() + r() + r() - 2
  c.setTransform(w / 1000, 0, 0, h / 562, 0, 0)
  function dot(x, y, s, color, a = 1) {
    c.globalAlpha = Math.min(1, Math.max(a, 0))
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, s, 0, tau)
    c.fill()
  }
  function glow(x, y, s, color, a = 1) {
    const g = c.createRadialGradient(x, y, 0, x, y, s)
    g.addColorStop(0, color)
    g.addColorStop(1, color + '00')
    c.globalAlpha = a
    c.fillStyle = g
    c.fillRect(x - s, y - s, 2 * s, 2 * s)
  }
  let palette = {
    attention: ['#080717', '#5631e6', '#bf9aff', '#f9d6ff'],
    nerf: ['#041827', '#099fa9', '#59e9ee', '#fdfbff'],
    diffusion: ['#1a0f1c', '#e73a39', '#ff944c', '#ffe4bb'],
    vit: ['#090f29', '#2e5dff', '#689dff', '#cdffff'],
    robot: ['#1e0d00', '#fb7416', '#fed461', '#fffaeb'],
    bert: ['#041914', '#099d77', '#50e8b8', '#c6fff2'],
    rag: ['#220c22', '#aa2961', '#fb71b2', '#ffddff'],
    resnet: ['#101524', '#4a28cb', '#a28df4', '#caecff'],
    challenge: ['#151a13', '#689429', '#b3f948', '#d6ffab'],
  }[id]
  let [bg, base, hi, light] = palette
  c.fillStyle = bg
  c.fillRect(0, 0, 1000, 562)
  c.globalCompositeOperation = 'lighter'
  glow(540, 280, 530, base, 0.21)
  if (id != 'challenge')
    for (let i = 0; i < 3000; i++) {
      let x = r() * 1000,
        y = r() * 562
      dot(x, y, r() ** 6 * 1.1 + 0.23, hi, r() ** 4 * 0.5)
      if (i % 65 == 0) glow(x, y, 4 + r() * 5, base, 0.4 * r())
    }
  function star(x, y, s, bright = 1) {
    glow(x, y, 28 * s, base, 0.34 * bright)
    glow(x, y, 12 * s, hi, 0.53 * bright)
    glow(x, y, 5 * s, light, 0.88 * bright)
    dot(x, y, 2.2 * s, '#fffaff', bright)
  }
  if (id == 'attention') {
    // A perspective lattice of partially connected token planes.
    for (let i = 0; i < 34; i++) {
      let x = r() * 1100 - 50,
        y = 285 + 180 * sin(x * 0.007 + 1.1) + gauss() * 130
      glow(x, y, 80 + 170 * r(), r() < 0.4 ? '#831edb' : '#203bfa', 0.09 * r())
    }
    for (let i = -2; i < 5; i++) {
      let x = 500 + i * 217,
        tilt = -27
      for (let k = 0; k < 10; k++) {
        let y = -50 + 66 * k + sin(i) * 24
        glow(x + tilt * (k - 4) + gauss() * 25, y, r() * 9 + 1, hi, r() * 0.4)
      }
    }
    let cols = [
      [-145, 254, 46, -1],
      [123, 275, 79, 6],
      [370, 280, 55, 6],
      [628, 254, 58, 5],
      [879, 264, 77, 6],
      [1140, 262, 50, 8],
    ]
    const nodes = cols.map(([x, y, a, h], i) =>
      Array.from({ length: 9 }, (_, j) => {
        let z = j - 4
        return [
          x + z * h + sin(z * 1.4 + i) * 7 + gauss() * 5,
          y + z * a + sin(i * 3 + j * 1.3) * 9 + gauss() * 6,
        ]
      }),
    )
    function curve(x, y, x2, y2, d, e, b, t) {
      let u = 1 - t
      return [
        x + (x2 - x) * (t * t * (3 - 2 * t) + 0.96 * u * t * (u - t)),
        u * u * u * y +
          3 * t * u * u * (y + d) +
          3 * t * t * u * (y2 + e) +
          t * t * t * y2 +
          b * sin(t * Math.PI),
      ]
    }
    for (let plane = 0; plane < 5; plane++) {
      let left = nodes[plane],
        right = nodes[plane + 1]
      for (let i = 0; i < 9; i++)
        for (let j = 0; j < 9; j++) {
          const [x, y] = left[i],
            [X, Y] = right[j]
          if (abs(i - j) > 5 || r() < 0.24) continue
          let power = r() ** 3,
            d = gauss() * 32,
            e = gauss() * 29
          let color = r() < 0.25 ? '#669aff' : r() < 0.65 ? '#8759ff' : '#cf73ff'
          for (let k = 0; k < 5; k++) {
            let b = gauss() * 15
            let path = new Path2D()
            for (let s = 0; s <= 48; s++) {
              const [cx, cy] = curve(x, y, X, Y, d, e, b, s / 48)
              path.lineTo(cx, cy)
            }
            c.globalAlpha = k === 0 ? 0.22 + 0.46 * power : 0.04 + 0.14 * power
            c.lineWidth = k === 0 ? 0.7 + power * 0.9 : 0.5
            c.strokeStyle = color
            c.stroke(path)
            if (k === 0) {
              c.lineWidth = 5
              c.globalAlpha = 0.08 * power
              c.stroke(path)
            }
            for (let n = 0; n < 12; n++) {
              let [cx, cy] = curve(x, y, X, Y, d, e, b, r())
              cy += gauss() * 3
              dot(cx, cy, r() ** 4 * 1.1 + 0.22, color, 0.19 + r() * 0.54)
              if (r() > 0.987) star(cx, cy, 0.24 + r() * 0.31, 0.8)
            }
          }
        }
    }
    for (let i = 1; i < 5; i++)
      nodes[i].forEach(([x, y], j) => {
        let s = (j === 0 || j === 8 ? 0.42 : 1) * (0.8 + r() * 1.35)
        glow(x, y, s * 37, base, 0.28)
        glow(x, y, s * 11, hi, 0.45)
        star(x, y, s * 1.32)
        c.save()
        c.translate(x, y)
        c.scale(1, 0.032)
        glow(0, 0, 45 * s, hi, 0.35)
        c.restore()
        for (let a = 0; a < 85; a++)
          dot(x + gauss() * 22, y + gauss() * 18, r() ** 4 * 1.2 + 0.25, light, 0.54 * r())
      })
    for (let i = 0; i < 270; i++) {
      let x = r() * 1000,
        y = r() * 562,
        s = r() ** 4 * 6 + 0.3
      glow(x, y, s, hi, r() ** 2 * 0.77)
    }
  } else if (id === 'nerf' || id === 'challenge') {
    let challenge = id === 'challenge'
    if (!challenge) {
      glow(619, 191, 229, '#df9b62', 0.66)
      glow(619, 200, 104, '#ffd5a5', 0.75)
      dot(615, 198, 45, '#fff3cc')
    }
    // Contour mesh cut from a layered terrain function.
    let height = (x, z) => {
      let v = x / 100 + z * 0.02
      return (
        (challenge ? 450 : 275) +
        z * 2.3 -
        (challenge ? 235 : 164) * exp(-(((x - 716 + z * 1.12) / 168) ** 2) - ((z - 29) / 42) ** 2) -
        (challenge ? 90 : 142) * exp(-(((x - 200 - z * 1.7) / 147) ** 2) - ((z - 42) / 38) ** 2) +
        sin(v + z * 0.053) * 58 +
        cos(v * 2.4 + z * 0.09) * 29 +
        sin(3 * v + z * 0.31) * 13 +
        cos(9 * v + z * 0.5) * 5
      )
    }
    for (let z = -10; z < 195; z += 1.75) {
      let p = new Path2D()
      for (let i = -20; i < 1020; i += 4) p.lineTo(i, height(i, z))
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
      let p2 = new Path2D(p)
      p2.lineTo(1020, 800)
      p2.lineTo(-10, 800)
      p2.closePath()
      c.fillStyle = bg
      c.fill(p2)
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = hi
      c.lineWidth = challenge ? 1.15 : 1.4
      c.globalAlpha = challenge ? 0.32 : 0.23
      c.stroke(p)
      for (let x = -5; x < 1010; x += challenge ? 9 : 6) {
        let y = height(x, z)
        dot(x, y, r() * 1.2 + 0.68, hi, 0.38 + r() * 0.58)
        if (r() < 0.03) glow(x, y, 6, hi, 0.63)
        if (!challenge && r() < 0.08) dot(x + gauss() * 5, y - gauss() * 16, r() * 1.9, light, 0.5)
      }
    }
  } else if (id === 'vit' || id === 'resnet') {
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 10; x++)
        for (let z = 0; z < 4; z++) {
          let a = (x - y) * 68 + 410,
            b = (x + y) * 29 + 137 - z * 67 - 31 * sin(x * 0.7 + y * 0.23),
            e = id === 'resnet'
          if (e && z !== 2) continue
          if (!e && r() < 0.41) continue
          c.globalCompositeOperation = 'source-over'
          for (let [path, color] of [
            [
              [
                [0, 0],
                [61, 26],
                [61, 82],
                [0, 55],
              ],
              '#15194f',
            ],
            [
              [
                [61, 26],
                [122, 0],
                [122, 55],
                [61, 82],
              ],
              '#101027',
            ],
            [
              [
                [0, 0],
                [61, -26],
                [122, 0],
                [61, 26],
              ],
              r() < 0.28 ? hi : base,
            ],
          ]) {
            c.beginPath()
            path.forEach(([x, y]) => c.lineTo(a + x, b + y))
            c.closePath()
            c.fillStyle = color
            c.globalAlpha = 1
            c.fill()
            c.strokeStyle = hi
            c.lineWidth = 1.6
            c.stroke()
          }
          c.globalCompositeOperation = 'lighter'
          glow(a + 61, b + 13, 84, base, 0.52)
          star(a + 61, b + 26, 1)
        }
  } else {
    let mode = id === 'robot' ? 1 : id === 'bert' ? 2 : id === 'rag' ? 3 : 0
    glow(512, 271, 380, base, 0.25)
    for (let i = 0; i < 48000; i++) {
      let u = r() * tau,
        v = r() * tau,
        j = gauss(),
        a = 190 + 64 * cos(v) + 45 * sin(3 * u),
        x = a * cos(u),
        y = a * sin(u),
        z = 68 * sin(v) + 60 * sin(2 * u)
      if (mode === 1) {
        x = (220 + j * 6) * cos(u)
        y = (220 + j * 6) * sin(u)
        z = (Math.floor(r() * 4) - 1.5) * 60
      }
      if (mode === 2) {
        x = u * 190 - 600
        y = 105 * cos(u * 4 + Math.round(r()) * Math.PI)
        z = j * 32
      }
      if (mode === 3) {
        x = 250 * cos(u)
        y = 280 * sin(u) * cos(u)
        z = 80 * sin(v) + j * 15
      }
      let X = 490 + 1.26 * x + 0.62 * z + j * 10,
        Y = 281 + 0.69 * y + 0.74 * z - 0.32 * x + j * 15
      if (r() < 0.12) {
        X += gauss() * 92
        Y += gauss() * 77
      }
      let b = 0.5 + 0.48 * sin(u * 4 + v + 2.1)
      dot(X, Y, r() * 2 + 0.4, r() < 0.4 ? base : hi, 0.25 + b * 0.6)
      if (r() > 0.993) star(X, Y, 1.25 * r())
    }
  }
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 1
  let g = c.createLinearGradient(0, 0, 0, 562)
  g.addColorStop(0, '#02020b3d')
  g.addColorStop(0.42, '#00000000')
  g.addColorStop(1, '#0503105f')
  c.fillStyle = g
  c.fillRect(0, 0, 1000, 562)
}

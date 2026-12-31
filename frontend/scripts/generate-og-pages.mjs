import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const frontendDir = path.resolve(__dirname, '..')
const distDir = path.join(frontendDir, 'dist')
const baseHtmlPath = path.join(distDir, 'index.html')
const papersPath = path.resolve(frontendDir, '../server/data/papers.json')

const SITE_URL = 'https://thepaperloop.vercel.app'

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const baseHtml = fs.readFileSync(baseHtmlPath, 'utf8')
const papers = JSON.parse(fs.readFileSync(papersPath, 'utf8'))

const headEnd = baseHtml.indexOf('</head>')
if (headEnd === -1) {
  throw new Error('Could not find </head> in dist/index.html')
}

// Strip default title/description/og/twitter tags so each /p/{id}/index.html has clean unique metadata
const cleanBase = baseHtml
  .replace(/<title>[\s\S]*?<\/title>/i, '')
  .replace(/<meta\s+name="description"[^>]*>/gi, '')
  .replace(/<meta\s+property="og:[^"]*"[^>]*>/gi, '')
  .replace(/<meta\s+name="twitter:[^"]*"[^>]*>/gi, '')

for (const p of papers) {
  const title = esc(`${p.short} — ${p.title} | Paperloop`)
  const desc = esc(`${p.hook} ${p.slides.length} interactive diagrams, narrated voiceover, and source citations (${p.venue} ${p.year}).`)
  const pageUrl = `${SITE_URL}/p/${p.id}`
  const imgUrl = `${SITE_URL}/og/${p.id}.png`

  const meta = `    <title>${title}</title>
    <meta name="description" content="${desc}" />
    <meta property="og:site_name" content="Paperloop" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${pageUrl}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:image" content="${imgUrl}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="${imgUrl}" />`

  const outDir = path.join(distDir, 'p', p.id)
  fs.mkdirSync(outDir, { recursive: true })
  const html = cleanBase.replace('</head>', `${meta}\n  </head>`)
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8')
  console.log(`Generated dist/p/${p.id}/index.html -> ${imgUrl}`)
}

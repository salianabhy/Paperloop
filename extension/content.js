(() => {
  const match = location.pathname.match(/([0-9]{4}\.[0-9]{4,5})/)
  if (!match) return
  const arxivId = match[1]
  // Change this to your deployed domain when hosting publicly
  const appBase = 'https://thepaperloop.vercel.app'
  const btn = document.createElement('a')
  btn.href = `${appBase}/?arxiv=${encodeURIComponent(arxivId)}`
  btn.target = '_blank'
  btn.rel = 'noopener noreferrer'
  btn.textContent = 'Explain in Paperloop ↗'
  Object.assign(btn.style, {
    position: 'fixed',
    right: '18px',
    bottom: '18px',
    zIndex: '99999',
    padding: '10px 16px',
    borderRadius: '999px',
    background: '#c0f878',
    color: '#142009',
    fontFamily: 'Inter, -apple-system, sans-serif',
    fontSize: '13px',
    fontWeight: '700',
    textDecoration: 'none',
    boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
    border: '1px solid rgba(20,32,9,0.2)',
  })
  document.body.appendChild(btn)
})()

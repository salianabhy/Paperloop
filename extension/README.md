# Paperloop Chrome Extension (Manifest V3)

Adds a floating **Explain in Paperloop ↗** button on every `arxiv.org/abs/*` and `arxiv.org/pdf/*` page.

## Load Locally
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select this `extension/` folder.
3. Visit any arXiv paper (e.g. `https://arxiv.org/abs/1706.03762`) and click **Explain in Paperloop ↗**.

For production, edit `appBase` in `content.js` to match your deployed domain (currently `https://thepaperloop.vercel.app`).

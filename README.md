# Paperloop

A research learning prototype for an MIT Bengaluru campus pilot. Paperloop is a working name. The demo is independent of the institute.

## Open it

**Quick demo** — Open `frontend/dist/index.html` directly in a recent desktop Chrome or Edge window. You can also use the separately supplied Paperloop.html file. This mode works offline, including PDF text extraction. Local browser storage holds your saved items, PDF files and sample posts. Moving the file or clearing browser data can reset this storage. Open the file from disk in a normal browser window for full storage access.

**Full application** — Unzip first. In the folder containing this guide, run the following command in Terminal with Python 3.10 or later. Python 3.12 was used in testing.

```sh
python3 run.py
```

On macOS, Start-Mac.command runs the same launcher. On Windows use Start-Windows.bat or `py -3 run.py`. The first launch needs internet to create a project-local virtual environment and install the pinned Python packages. The launcher starts the FastAPI server on the loopback interface and opens [Paperloop](http://127.0.0.1:8000). Press Ctrl+C to stop. For a different port use `python3 run.py --port 8010`. Node and npm are only needed for changing the frontend.

The HTML demo and Python server use separate stores. Open the server edition when you want to use accounts and shared posts.

## Five-minute walkthrough

1. In Discover, open **Attention Is All You Need** and press Play. Switch captions or narration on and off. Click a timestamp under Transcript to jump to that section. Left and right arrow keys or horizontal swipes move between papers.
2. Bookmark the paper. Open **Ask Research AI**, switch depth and ask which datasets were used. Follow the page link and check the training data in the original. Compare Transformer with BERT or Vision Transformer with ResNet.
3. Open **Paper2Build**. Select the beginner attention visualizer. Choose **Try visualizer**, select a word, move the temperature slider and watch the distribution change. The hand-picked vectors are a teaching example. Download the Python starter or export any project roadmap as Markdown.
4. Start a project, check a milestone and reload. Open **My projects** to continue. Create an account to retain guest work and publish progress to the shared campus feed. Signing into an existing account switches libraries and does not merge guest data.
5. Join a group and open the weekly challenge. Each Monday, India time, the challenge rotates to the next paper’s beginner project. Use **Submit to challenge** on its roadmap to share a result or repository. Sample posts are labeled. Only the server edition shares new posts among browser sessions.
6. Try **Upload paper** with an unlocked English text PDF of up to 12 MB and 80 pages. Search a phrase from the text. Page links open the original document. **My uploads** lets you delete a PDF and its linked projects. Use a copy without sensitive material during the pilot.

## What powers the app

| Capability | How it works |
| --- | --- |
| Discovery | Eight curated titles with locally generated artwork, 50–60 second slide sequences, transcripts, captions and optional browser speech synthesis. For you ranks the queue by bookmarked topics and group membership when the feed opens. |
| Understanding | Three reading depths per curated paper, ranked lexical search with question cues, page citations, and comparison across methods, datasets, results, compute and limitations. Key-free answers return authored notes or matching excerpts. |
| Uploads | PDF.js in the standalone file and pypdf on the server. Up to 280 sentence excerpts per file are indexed, with the first 24,000 characters considered per page. Automatically selected sentences are labeled as excerpts. Scans need OCR. Complex layouts, equations and tables can extract poorly. |
| Paper2Build | 24 curated project plans plus PDF-based templates. Each has four milestones. The live model can propose alternatives. The first beginner plan includes an interactive worked example and Python starter. |
| Community | The server stores accounts, bookmarks, project progress, groups, history, PDFs and posts in SQLite. The feed refreshes every 30 seconds and shows the latest 250 posts. |
| Voice and sources | Narration uses the voices installed or provided by the browser. A voice may need network access. Captions work without speech. Academic source links and GitHub references open external sites. |

### Optional local arXiv index

Run `python3 run.py --index` once to fetch the eight listed public arXiv PDFs, extract searchable passages, cache them under `server/index/` and start Paperloop. The curated notes stay available if a download fails. Alternatively, put a paper under `server/index/` with its arXiv ID as the filename, such as `1706.03762.pdf`, before running that command. Delete the corresponding cached JSON to rebuild that paper’s index. The optional index is intended for local reading. Review each source’s license before redistributing any extracted material. No third-party paper PDFs or full-text caches are in the distribution.

### Optional live generation

Paperloop supports a server-side OpenAI-compatible chat completions endpoint that accepts JSON object mode. Set environment variables in the shell that launches Paperloop. Use your provider’s actual base URL including its version path, model identifier and secret. The default base URL is `https://api.openai.com/v1`. The provider may charge for usage.

```sh
export PAPERLOOP_API_URL="https://your-provider.example/v1"
export PAPERLOOP_MODEL="your-model-id"
read -s PAPERLOOP_API_KEY
export PAPERLOOP_API_KEY
python3 run.py
```

Sign in, enable **Use connected AI model** under Research AI, then ask a question or generate a summary. Use **Generate alternative** on an unstarted roadmap for a new project plan. Each request sends the paper title, question or level, and selected passages to that provider. Keep keys on the server. No credentials are bundled. The local reader runs independently of the provider. Check every generated claim yourself. The server verifies citation IDs against the passages it sent, which cannot establish that each claim is true.

### Running the downloaded starter

The optional `attention.py` demo uses PyTorch and Streamlit. Install them in a separate Python environment and run the downloaded file there.

```sh
python3 -m pip install torch streamlit
python3 -m streamlit run attention.py
```

## Source map

| Path | Purpose |
| --- | --- |
| `server/app.py` | FastAPI routes, session management, per-user data, community posts and static hosting |
| `server/study.py` | Text extraction and optional model integration |
| `server/catalog.py` | Optional local source ingestion |
| `server/data/papers.json` | Citation targets, reading notes, slides and roadmaps |
| `frontend/src/main.jsx` | Navigation, library, research, projects, community and dialogs |
| `frontend/src/Player.jsx` | Timed slides, speech and playback controls |
| `frontend/src/Playground.jsx` | Interactive attention explorer, roadmap export and Python starter |
| `frontend/src/data.js` and `offline.js` | Ranking and local browser storage |
| `frontend/art/` | Reproducible canvas artwork generator |
| `frontend/dist/index.html` | Prebuilt single-file React app, including fonts, artwork, PDF.js and third-party notices |

For frontend development, start the Python application first, then in another terminal use a Node 22.12+ or 24 installation.

```sh
cd frontend
npm ci
npm run dev
npm run build
```

The Vite development proxy uses port 8000. Rebuild after changing the catalog or client. The server includes an interactive route inventory at [API docs](http://127.0.0.1:8000/docs). To regenerate artwork, install Python Playwright and its Chromium browser, then run `python3 frontend/art/render.py` from the project root and rebuild.

## Testing

```sh
python3 run.py --test
.venv/bin/python -m pip install playwright
.venv/bin/python -m playwright install chromium
.venv/bin/python -m tests.browser
```

Windows uses `.venv\Scripts\python.exe`. The browser suite launches a temporary server, exercises the compiled frontend and repeats the flow with the network disabled using a local file. Set `CHROME_BIN` to use a local Chromium executable. The suite tests navigation, bookmarks, comparison, grounded retrieval, project downloads, progress, registration, posting, uploads, deletion and responsive widths. The API suite uses a mock model response to check source IDs and malformed output. It never sends test material to an AI provider.

## Pilot boundaries

Use this as a local prototype. Browser profiles connected to the same server can see one another’s posts. Accounts use email and password with no institutional verification or recovery service. Sessions expire after 30 days. The database defaults to `server/paperloop.db`; set `PAPERLOOP_DB` to a writable path to relocate it. Server administrators can read the database, including uploaded documents. Only use material you have permission to process.

Before a public deployment, add institution login, moderation, rate and spending limits, isolated document processing, data retention controls, backups and HTTPS. Set `PAPERLOOP_HTTPS=1` behind HTTPS to mark session cookies secure. No public site, paid tier, marketing campaign or external usage tracking is configured.

### Research sources

The journal or conference label is separate from the arXiv copy linked in the app. The RT-1 entry is labeled as an arXiv preprint. Explanations are teaching notes and project plans are suggestions. Page links refer to the PDF pagination used during preparation and may change with revisions.

- [Attention Is All You Need](https://arxiv.org/abs/1706.03762)
- [NeRF](https://arxiv.org/abs/2003.08934)
- [Denoising Diffusion Probabilistic Models](https://arxiv.org/abs/2006.11239)
- [Vision Transformer](https://arxiv.org/abs/2010.11929)
- [BERT](https://arxiv.org/abs/1810.04805)
- [RT-1](https://arxiv.org/abs/2212.06817)
- [Retrieval-Augmented Generation](https://arxiv.org/abs/2005.11401)
- [Deep Residual Learning](https://arxiv.org/abs/1512.03385)


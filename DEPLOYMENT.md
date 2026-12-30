# Deploying Paperloop

## Quick Docker Deploy (Fly.io / Render / Railway)
1. Copy `.env.example` to `.env` and fill in optional keys (`PAPERLOOP_API_KEY`, `PAPERLOOP_MODEL`, `PAPERLOOP_TTS_KEY`).
2. Mount a persistent volume at `/data` (holds `paperloop.db` and cached index).
3. Build & run:
   ```sh
   docker build -t paperloop .
   docker run -p 8000:8000 -v $(pwd)/data:/data --env-file .env paperloop
   ```

## Launch Checklist for Public Scale
- **Database & Blob Storage**: Swap SQLite (`server/app.py`) for PostgreSQL (`pgvector`) + Cloudflare R2 / S3 for uploaded PDFs and cached TTS MP3s.
- **Auth**: Add Google / GitHub OAuth or institutional SSO alongside existing scrypt email/password auth.
- **Background Queue**: Move `extract_pdf` + multimodal LLM vision calls + TTS pre-generation into a worker queue (ARQ / Celery / Redis) with SSE progress events.
- **Billing & Analytics**: Plug in Stripe Checkout (Free / Pro / Campus plans) and privacy-friendly analytics (PostHog / Plausible).
- **Security**: Keep `PAPERLOOP_HTTPS=1` behind TLS, enable CDN rate limits, and review uploaded-content retention policies.
- **Chrome Extension**: Update `appBase` inside `extension/content.js` to your live HTTPS domain before packaging to the Chrome Web Store.

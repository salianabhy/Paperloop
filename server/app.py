"""Paperloop campus prototype. Run with python -m uvicorn server.app:app."""

import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    UploadFile,
)
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .study import extract_pdf, generate, llm_enabled, tts_enabled
from .catalog import cached
from .lecture_engine import parse_paper_structure, build_deep_lecture

ROOT = Path(__file__).resolve().parent
_ENV_FILE = ROOT.parent / ".env"
if _ENV_FILE.is_file():
    for _line in _ENV_FILE.read_text(encoding="utf-8").splitlines():
        _s = _line.strip()
        if _s and not _s.startswith("#") and "=" in _s:
            _k, _v = _s.split("=", 1)
            os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))

DB = Path(os.getenv("PAPERLOOP_DB", ROOT / "paperloop.db"))
PAPERS = {
    p["id"]: p for p in json.loads((ROOT / "data/papers.json").read_text("utf-8"))
}
GROUPS = ["AI & ML", "Computer Vision", "Robotics", "NLP", "Generative AI"]
LIMIT = 12 * 1024 * 1024
app = FastAPI(title="Paperloop", version="1.0.0")


def connect():
    db = sqlite3.connect(DB, timeout=10, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def setup():
    with connect() as db:
        db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, password TEXT,
          state TEXT DEFAULT '{"saved":[],"projects":{},"groups":[],"history":[]}', version INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY, uid INTEGER REFERENCES users(id), expires INTEGER);
        CREATE TABLE IF NOT EXISTS uploads (
          id TEXT PRIMARY KEY, uid INTEGER REFERENCES users(id), data TEXT, pdf BLOB);
        CREATE TABLE IF NOT EXISTS figures (
          pid TEXT, id TEXT, uid INTEGER REFERENCES users(id), mime TEXT, data BLOB,
          PRIMARY KEY (pid, id));
        CREATE TABLE IF NOT EXISTS posts (
          id INTEGER PRIMARY KEY, uid INTEGER REFERENCES users(id), paper TEXT,
          topic TEXT, body TEXT, link TEXT, project TEXT, challenge TEXT, created INTEGER);
        CREATE TABLE IF NOT EXISTS trending_cache (
          id INTEGER PRIMARY KEY CHECK (id = 1), updated REAL, items TEXT);
        CREATE TABLE IF NOT EXISTS lectures (
          pid TEXT PRIMARY KEY, uid INTEGER, status TEXT, progress INTEGER DEFAULT 0,
          stage TEXT, error TEXT, lecture_json TEXT, updated REAL);
        CREATE TABLE IF NOT EXISTS paper_code_cache (
          pid TEXT, kind TEXT, item_id TEXT, level TEXT,
          payload TEXT, verification_status TEXT, tokens_used INTEGER DEFAULT 0,
          cost_usd REAL DEFAULT 0.0, updated REAL,
          PRIMARY KEY (pid, kind, item_id, level));
        """)
    db.close()


setup()


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if origin and urlsplit(origin).netloc != request.headers.get("host"):
            return JSONResponse(
                {"detail": "Cross-origin write blocked."}, status_code=403
            )
        if int(request.headers.get("content-length", "0")) > LIMIT + 65536:
            return JSONResponse(
                {"detail": "The upload limit is 12 MB."}, status_code=413
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


# Function-scoped dependencies finish the transaction before the response reaches
# the browser. A follow-up read must see the document and user state together.
def database():
    """Use the same connection for session, library and file operations."""

    db = connect()
    try:
        with db:
            yield db
    finally:
        db.close()


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def login(db, response, uid, old=""):
    key = secrets.token_urlsafe(36)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE token=? OR expires<?", (digest(old), now))
    db.execute("INSERT INTO sessions VALUES (?,?,?)", (digest(key), uid, now + 2592000))
    response.set_cookie(
        "paperloop",
        key,
        httponly=True,
        samesite="lax",
        max_age=2592000,
        secure=os.getenv("PAPERLOOP_HTTPS") == "1",
    )


def current(
    request: Request, response: Response, db=Depends(database, scope="function")
):
    key = request.cookies.get("paperloop", "")
    u = db.execute(
        "SELECT users.* FROM users JOIN sessions ON uid=id WHERE token=? AND expires>?",
        (digest(key), int(time.time())),
    ).fetchone()
    if not u:
        if request.url.path != "/api/state" or request.method != "GET":
            raise HTTPException(401, "Session expired. Refresh the page.")
        uid = db.execute("INSERT INTO users(name) VALUES ('Guest student')").lastrowid
        login(db, response, uid)
        u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return u


def paper_for(pid, db, user):
    if pid in PAPERS:
        return PAPERS[pid]
    row = db.execute(
        "SELECT data FROM uploads WHERE uid=? AND id=?", (user["id"], pid)
    ).fetchone()
    if not row:
        raise HTTPException(404, "Paper unavailable.")
    return json.loads(row["data"])


def discussion(db, uid):
    rows = db.execute(
        """SELECT p.id,p.paper,p.topic,p.body,p.project,p.link,p.challenge,p.created,
                      u.name, p.uid=? AS mine FROM posts p JOIN users u ON u.id=p.uid
                      ORDER BY p.id DESC LIMIT 250""",
        (uid,),
    )
    return [dict(r) for r in rows]


@app.get("/api/state")
def state(user=Depends(current), db=Depends(database, scope="function")):
    files = db.execute(
        "SELECT data FROM uploads WHERE uid=? ORDER BY rowid DESC", (user["id"],)
    )
    return dict(
        profile={"name": user["name"], "email": user["email"]},
        version=user["version"],
        data=json.loads(user["state"]),
        files=[json.loads(f["data"]) for f in files],
        posts=discussion(db, user["id"]),
        live=llm_enabled(),
        workspace=os.getenv("PAPERLOOP_WORKSPACE", "MIT Bengaluru"),
    )


class Login(BaseModel):
    mode: Literal["login", "register"]
    email: str = Field(min_length=4, max_length=200)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(default="", max_length=44)


def password_hash(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=salt.encode(), n=16384, r=8, p=1
    ).hex()


@app.post("/api/auth")
def auth(
    body: Login,
    request: Request,
    response: Response,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    email = body.email.casefold().strip()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email address.")
    if body.mode == "register":
        if not body.name.strip() or user["email"]:
            raise HTTPException(422, "Enter a name using a guest profile.")
        salt = secrets.token_hex(16)
        try:
            uid = user["id"]
            db.execute(
                "UPDATE users SET name=?, email=?, password=? WHERE id=?",
                (
                    body.name.strip(),
                    email,
                    salt + "." + password_hash(body.password, salt),
                    uid,
                ),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(409, "That email is registered. Try signing in.")
    else:
        row = db.execute(
            "SELECT id,password FROM users WHERE email=?", (email,)
        ).fetchone()
        salt, expected = row["password"].split(".") if row else ("none", "")
        if not secrets.compare_digest(password_hash(body.password, salt), expected):
            raise HTTPException(401, "Check your email and password.")
        uid = row["id"]
    login(db, response, uid, request.cookies.get("paperloop", ""))
    return {"ok": True}


class ChangePassword(BaseModel):
    currentPassword: str = Field(min_length=8, max_length=128)
    newPassword: str = Field(min_length=8, max_length=128)


@app.post("/api/auth/change-password")
def change_password(
    body: ChangePassword,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    if not user["email"]:
        raise HTTPException(401, "Sign in first.")
    row = db.execute("SELECT password FROM users WHERE id=?", (user["id"],)).fetchone()
    salt, expected = row["password"].split(".") if row and row["password"] else ("none", "")
    if not secrets.compare_digest(password_hash(body.currentPassword, salt), expected):
        raise HTTPException(401, "Current password is incorrect.")
    new_salt = secrets.token_hex(16)
    db.execute(
        "UPDATE users SET password=? WHERE id=?",
        (new_salt + "." + password_hash(body.newPassword, new_salt), user["id"]),
    )
    return {"ok": True}


@app.post("/api/logout")
def logout(
    request: Request, response: Response, db=Depends(database, scope="function")
):
    db.execute(
        "DELETE FROM sessions WHERE token=?",
        (digest(request.cookies.get("paperloop", "")),),
    )
    response.delete_cookie("paperloop")
    return {"ok": True}


@app.delete("/api/account")
def delete_account(
    request: Request,
    response: Response,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    """GDPR-style full account, session, PDF, figure, and post deletion."""
    uid = user["id"]
    db.execute("DELETE FROM figures WHERE uid=?", (uid,))
    db.execute("DELETE FROM uploads WHERE uid=?", (uid,))
    db.execute("DELETE FROM posts WHERE uid=?", (uid,))
    db.execute("DELETE FROM sessions WHERE uid=?", (uid,))
    db.execute("DELETE FROM users WHERE id=?", (uid,))
    response.delete_cookie("paperloop")
    return {"ok": True}


_TRENDING_CACHE: dict[str, object] = {"ts": 0.0, "items": []}
_TRENDING_FALLBACK = [
    {
        "arxiv": "2501.12948",
        "title": "DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via RL",
        "summary": "Trains reasoning models directly via reinforcement learning with verifiable answers.",
        "by": "DeepSeek-AI",
        "date": "2025-01-22",
        "category": "cs.CL",
    },
    {
        "arxiv": "1706.03762",
        "title": "Attention Is All You Need",
        "summary": "Introduced the Transformer architecture powered by parallel self-attention.",
        "by": "Ashish Vaswani et al.",
        "date": "2017-06-12",
        "category": "cs.CL",
    },
    {
        "arxiv": "2003.08934",
        "title": "NeRF: Representing Scenes as Neural Radiance Fields",
        "summary": "Synthesizes novel 3D viewpoints from sparse 2D images via differentiable ray marching.",
        "by": "Ben Mildenhall et al.",
        "date": "2020-03-19",
        "category": "cs.CV",
    },
    {
        "arxiv": "2006.11239",
        "title": "Denoising Diffusion Probabilistic Models",
        "summary": "Generates crisp images by iteratively reversing a Gaussian noise schedule.",
        "by": "Jonathan Ho et al.",
        "date": "2020-06-19",
        "category": "cs.LG",
    },
]


def _refresh_trending():
    import xml.etree.ElementTree as ET
    import httpx

    try:
        res = httpx.get(
            "https://export.arxiv.org/api/query?search_query=cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.CV+OR+cat:cs.RO&sortBy=submittedDate&sortOrder=descending&max_results=8",
            timeout=10,
            follow_redirects=True,
        )
        res.raise_for_status()
        root = ET.fromstring(res.text)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        items = []
        for entry in root.findall("a:entry", ns):
            eid = (entry.findtext("a:id", "", ns) or "").strip()
            m = re.search(r"([0-9]{4}\.[0-9]{4,5})", eid)
            if not m:
                continue
            title = re.sub(r"\s+", " ", entry.findtext("a:title", "", ns) or "").strip()
            summary = re.sub(r"\s+", " ", entry.findtext("a:summary", "", ns) or "").strip()
            authors = [
                a.findtext("a:name", "", ns).strip()
                for a in entry.findall("a:author", ns)
            ]
            pub = (entry.findtext("a:published", "", ns) or "")[:10]
            cat_el = entry.find("a:category", ns)
            cat = cat_el.attrib.get("term", "cs.AI") if cat_el is not None else "cs.AI"
            items.append(
                {
                    "arxiv": m.group(1),
                    "title": title[:160],
                    "summary": summary[:240],
                    "by": ", ".join(authors[:2]) + (f" +{len(authors)-2}" if len(authors) > 2 else ""),
                    "date": pub,
                    "category": cat,
                }
            )
        if items:
            now = time.time()
            _TRENDING_CACHE["ts"] = now
            _TRENDING_CACHE["items"] = items
            with connect() as db:
                db.execute(
                    "INSERT OR REPLACE INTO trending_cache (id, updated, items) VALUES (1, ?, ?)",
                    (now, json.dumps(items)),
                )
            return items, False
    except Exception:
        pass
    # Load cached SQLite items or curated fallback so Trending is never empty
    with connect() as db:
        row = db.execute("SELECT updated, items FROM trending_cache WHERE id=1").fetchone()
        if row:
            items = json.loads(row["items"])
            _TRENDING_CACHE["ts"] = float(row["updated"])
            _TRENDING_CACHE["items"] = items
            return items, True
    return _TRENDING_FALLBACK, True


def _start_daily_trending_sync():
    import threading

    def _loop():
        while True:
            _refresh_trending()
            time.sleep(21600)  # refresh every 6 hours

    threading.Thread(target=_loop, daemon=True, name="paperloop-trending").start()


if os.getenv("PAPERLOOP_DISABLE_SYNC") != "1":
    _start_daily_trending_sync()


@app.get("/api/trending")
def trending():
    """Return hot daily arXiv CS papers (SQLite + 30-min cache + curated fallback)."""
    now = time.time()
    if _TRENDING_CACHE["items"] and now - float(_TRENDING_CACHE["ts"]) < 1800:
        return {"items": _TRENDING_CACHE["items"], "cached": True}
    items, cached_flag = _refresh_trending()
    return {"items": items, "cached": cached_flag}


@app.get("/api/og/{pid}.png")
def og_card_png(pid: str):
    """Render a crisp 1200x630 PNG social preview card for X/LinkedIn/WhatsApp."""
    import html as html_lib

    p = PAPERS.get(pid)
    if not p:
        raise HTTPException(404, "Paper unavailable.")
    title = html_lib.escape(p["short"] if len(p["title"]) > 58 else p["title"])
    subtitle = html_lib.escape(p["title"][:84])
    by = html_lib.escape(f"{p['by']} · {p['venue']} {p['year']}")
    flow = (p.get("slides") or [{}])[0].get("diagram", ["Input", "Method", "Result"])[:3]
    boxes = []
    for i, label in enumerate(flow):
        bx = 120 + i * 330
        esc = html_lib.escape(str(label)[:16])
        boxes.append(
            f'<rect x="{bx}" y="310" width="270" height="84" rx="14" fill="#{"0f172a" if i == 1 else "ffffff"}" stroke="#{"2563eb" if i == 1 else "cbd5e1"}" stroke-width="3"/>'
            f'<text x="{bx + 135}" y="362" text-anchor="middle" font-family="sans-serif" font-size="26" font-weight="700" fill="#{"c0f878" if i == 1 else "0f172a"}">{esc}</text>'
        )
        if i < len(flow) - 1:
            boxes.append(
                f'<line x1="{bx + 272}" y1="352" x2="{bx + 328}" y2="352" stroke="#2563eb" stroke-width="4"/>'
            )
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
      <rect width="1200" height="630" fill="#0d0f14"/>
      <rect x="44" y="40" width="1112" height="550" rx="28" fill="#141720" stroke="#2b3040" stroke-width="2"/>
      <text x="86" y="102" font-family="sans-serif" font-size="30" font-weight="800" fill="#c0f878">Paperloop</text>
      <text x="242" y="101" font-family="sans-serif" font-size="22" font-weight="600" fill="#94a3b8">Interactive Diagram Explainer</text>
      <rect x="86" y="138" width="1028" height="310" rx="20" fill="#f8fafc"/>
      <text x="120" y="206" font-family="sans-serif" font-size="40" font-weight="800" fill="#0f172a">{title}</text>
      <text x="120" y="248" font-family="sans-serif" font-size="22" fill="#475569">{subtitle}</text>
      {''.join(boxes)}
      <text x="86" y="514" font-family="sans-serif" font-size="24" font-weight="600" fill="#f8fafc">{by}</text>
      <text x="86" y="550" font-family="sans-serif" font-size="19" fill="#94a3b8">Click diagrams · Narrated voice · Source citations · arXiv:{html_lib.escape(p['arxiv'])}</text>
      <rect x="938" y="492" width="176" height="52" rx="26" fill="#c0f878"/>
      <text x="1026" y="526" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="800" fill="#142009">Explore →</text>
    </svg>"""
    try:
        import pymupdf

        doc = pymupdf.open(stream=svg.encode("utf-8"), filetype="svg")
        pix = doc[0].get_pixmap(alpha=False)
        png = pix.tobytes("png")
        doc.close()
        return Response(png, media_type="image/png", headers={"Cache-Control": "public, max-age=3600"})
    except Exception:
        return Response(svg, media_type="image/svg+xml")


@app.get("/p/{pid}")
def share_page(pid: str, request: Request):
    """Dynamic Open Graph landing page for social previews (X, LinkedIn, WhatsApp)."""
    import html as html_lib

    p = PAPERS.get(pid)
    if not p:
        raise HTTPException(404, "Paper unavailable.")
    title = html_lib.escape(f"{p['title']} — Paperloop Interactive Explainer")
    desc = html_lib.escape(p["hook"])
    origin = str(request.base_url).rstrip("/")
    og_img = f"{origin}/api/og/{pid}.png"
    target = f"/#paper={pid}&tab=Discover"
    body = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{title}</title>
  <meta name="description" content="{desc}" />
  <meta property="og:title" content="{title}" />
  <meta property="og:description" content="{desc}" />
  <meta property="og:type" content="article" />
  <meta property="og:image" content="{og_img}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{title}" />
  <meta name="twitter:description" content="{desc}" />
  <meta name="twitter:image" content="{og_img}" />
  <meta http-equiv="refresh" content="0; url={target}" />
</head>
<body style="background:#101113;color:#f5f5f7;font-family:Inter,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center">
  <div>
    <h1>{html_lib.escape(p['short'])}</h1>
    <p>{desc}</p>
    <img src="/api/og/{pid}.png" alt="{title}" style="max-width:640px;width:100%;border-radius:16px;margin:20px 0"/>
    <div><a href="{target}" style="color:#c0f878;font-weight:700">Open interactive explainer →</a></div>
  </div>
</body>
</html>"""
    return Response(body, media_type="text/html; charset=utf-8")


class Snapshot(BaseModel):
    version: int
    saved: list[str]
    projects: dict[str, dict]
    groups: list[str]
    history: list[str]


@app.put("/api/state")
def update(
    body: Snapshot, user=Depends(current), db=Depends(database, scope="function")
):
    data = body.model_dump(exclude={"version"})
    available = set(PAPERS) | {
        r[0] for r in db.execute("SELECT id FROM uploads WHERE uid=?", (user["id"],))
    }
    if (
        not set(body.saved + body.history) <= available
        or not set(body.groups) <= set(GROUPS)
        or len(json.dumps(data)) > 300000
    ):
        raise HTTPException(422, "Invalid library changes.")
    for key, proj in body.projects.items():
        plan = proj.get("plan")
        if (
            proj.get("paper") not in available
            or proj.get("level") not in (0, 1, 2)
            or key != f"{proj['paper']}-{proj['level']}"
            or not isinstance(plan, dict)
            or not all(
                isinstance(plan.get(k), str)
                for k in ("title", "dataset", "description")
            )
            or not all(
                isinstance(plan.get(k), list)
                and all(isinstance(s, str) for s in plan[k])
                for k in ("steps", "stack")
            )
            or len(plan["steps"]) != 4
            or not isinstance(proj.get("done"), list)
            or not all(i in range(4) for i in proj["done"])
        ):
            raise HTTPException(422, "Invalid roadmap.")
    updated = db.execute(
        "UPDATE users SET state=?, version=version+1 WHERE id=? AND version=?",
        (json.dumps(data), user["id"], body.version),
    )
    if not updated.rowcount:
        raise HTTPException(
            409, "Your library changed in another window. Refresh and try again."
        )
    return {"version": body.version + 1}


class ArxivImport(BaseModel):
    input: str = Field(min_length=4, max_length=240)


def _extract_arxiv_id(raw: str) -> str:
    s = raw.strip()
    m = re.search(r"([0-9]{4}\.[0-9]{4,5}(?:v[0-9]+)?)", s)
    if not m:
        raise HTTPException(
            422, "Enter a valid arXiv URL or ID (e.g. 2501.12948 or https://arxiv.org/abs/1706.03762)."
        )
    return m.group(1)


@app.post("/api/import/arxiv")
def import_arxiv(
    body: ArxivImport,
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    import xml.etree.ElementTree as ET
    import httpx

    _rate_limit(user["id"], "arxiv", limit=8, window=60.0)
    aid = _extract_arxiv_id(body.input)
    base_id = re.sub(r"v\d+$", "", aid)
    meta_title = ""
    meta_authors = ""
    meta_year = ""
    try:
        meta_res = httpx.get(
            f"https://export.arxiv.org/api/query?id_list={aid}",
            timeout=15,
            follow_redirects=True,
        )
        if meta_res.status_code == 200:
            root = ET.fromstring(meta_res.text)
            ns = {"a": "http://www.w3.org/2005/Atom"}
            entry = root.find("a:entry", ns)
            if entry is not None:
                t_el = entry.find("a:title", ns)
                if t_el is not None and t_el.text:
                    meta_title = re.sub(r"\s+", " ", t_el.text).strip()[:160]
                names = [
                    a.find("a:name", ns).text.strip()
                    for a in entry.findall("a:author", ns)
                    if a.find("a:name", ns) is not None and a.find("a:name", ns).text
                ]
                if names:
                    meta_authors = ", ".join(names[:3]) + (
                        f" +{len(names) - 3} more" if len(names) > 3 else ""
                    )
                p_el = entry.find("a:published", ns)
                if p_el is not None and p_el.text:
                    meta_year = p_el.text[:4]
        pdf_res = httpx.get(
            f"https://arxiv.org/pdf/{aid}", timeout=45, follow_redirects=True
        )
        pdf_res.raise_for_status()
        raw = pdf_res.content
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            502, "Could not fetch this paper from arXiv. Check the ID or try uploading the PDF."
        ) from exc

    if len(raw) > LIMIT:
        raise HTTPException(413, "This arXiv PDF exceeds the 12 MB limit.")
    paper, blobs = extract_pdf(raw, meta_title, with_blobs=True)
    paper["arxiv"] = base_id
    if meta_authors:
        paper["by"] = meta_authors
    if meta_year:
        paper["year"] = meta_year
    paper["venue"] = "arXiv"
    db.execute(
        "INSERT INTO uploads VALUES(?,?,?,?)",
        (paper["id"], user["id"], json.dumps(paper), raw),
    )
    for fid, mime, blob in blobs:
        db.execute(
            "INSERT INTO figures VALUES(?,?,?,?,?)",
            (paper["id"], fid, user["id"], mime, blob),
        )
    return paper


@app.post("/api/upload")
def upload(
    file: UploadFile = File(...),
    title: str = Form("", max_length=160),
    user=Depends(current),
    db=Depends(database, scope="function"),
):
    raw = file.file.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise HTTPException(413, "The upload limit is 12 MB.")
    paper, blobs = extract_pdf(raw, title, with_blobs=True)
    db.execute(
        "INSERT INTO uploads VALUES(?,?,?,?)",
        (paper["id"], user["id"], json.dumps(paper), raw),
    )
    for fid, mime, blob in blobs:
        db.execute(
            "INSERT INTO figures VALUES(?,?,?,?,?)",
            (paper["id"], fid, user["id"], mime, blob),
        )
    return paper


@app.get("/api/figure/{pid}/{fid}")
def figure(
    pid: str, fid: str, user=Depends(current), db=Depends(database, scope="function")
):
    row = db.execute(
        "SELECT mime, data FROM figures WHERE uid=? AND pid=? AND id=?",
        (user["id"], pid, fid),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Figure unavailable.")
    return Response(row["data"], media_type=row["mime"])


@app.get("/api/pdf/{pid}")
def pdf(pid: str, user=Depends(current), db=Depends(database, scope="function")):
    row = db.execute(
        "SELECT pdf FROM uploads WHERE uid=? AND id=?", (user["id"], pid)
    ).fetchone()
    if not row:
        raise HTTPException(404, "Paper unavailable.")
    return Response(
        row["pdf"],
        media_type="application/pdf",
        headers={"Content-Disposition": "inline; filename=paper.pdf"},
    )


@app.delete("/api/pdf/{pid}")
def remove(pid: str, user=Depends(current), db=Depends(database, scope="function")):
    if pid in PAPERS:
        raise HTTPException(400, "Select a private upload.")
    paper_for(pid, db, user)
    data = json.loads(user["state"])
    for k in ("saved", "history"):
        data[k] = [v for v in data[k] if v != pid]
    data["projects"] = {k: v for k, v in data["projects"].items() if v["paper"] != pid}
    db.execute("DELETE FROM figures WHERE uid=? AND pid=?", (user["id"], pid))
    db.execute("DELETE FROM uploads WHERE uid=? AND id=?", (user["id"], pid))
    result = db.execute(
        "UPDATE users SET state=?,version=version+1 WHERE id=? AND version=?",
        (json.dumps(data), user["id"], user["version"]),
    )
    if not result.rowcount:
        raise HTTPException(409, "Library changed during removal. Refresh and retry.")
    return {"ok": True}


class Message(BaseModel):
    paper: str
    topic: str
    body: str = Field(min_length=1, max_length=1400)
    link: str = Field(default="", max_length=500)
    project: str = Field(default="", max_length=180)
    challenge: str = Field(default="", max_length=16)


@app.get("/api/posts")
def posts(user=Depends(current), db=Depends(database, scope="function")):
    return discussion(db, user["id"])


@app.post("/api/posts")
def publish(
    body: Message, user=Depends(current), db=Depends(database, scope="function")
):
    if not user["email"]:
        raise HTTPException(403, "Create an account before posting.")
    if (
        body.paper not in PAPERS
        or body.topic not in GROUPS
        or not body.body.strip()
        or (
            body.link
            and not re.fullmatch(r"https://[A-Za-z0-9.-]+(?:[/?#]\S*)?", body.link)
        )
    ):
        raise HTTPException(422, "Check your text, public paper, group and HTTPS link.")
    db.execute(
        "INSERT INTO posts(uid,paper,topic,body,link,project,challenge,created) VALUES (?,?,?,?,?,?,?,?)",
        (
            user["id"],
            body.paper,
            body.topic,
            body.body.strip(),
            body.link,
            body.project,
            body.challenge,
            int(time.time()),
        ),
    )
    return discussion(db, user["id"])


@app.delete("/api/posts/{post_id}")
def remove_post(
    post_id: int, user=Depends(current), db=Depends(database, scope="function")
):
    if not db.execute(
        "DELETE FROM posts WHERE uid=? AND id=?", (user["id"], post_id)
    ).rowcount:
        raise HTTPException(404, "Post unavailable.")
    return discussion(db, user["id"])


@app.get("/api/excerpts/{pid}")
def source_notes(pid: str, user=Depends(current)):
    if pid not in PAPERS:
        raise HTTPException(404, "Paper unavailable.")
    return cached(PAPERS[pid])


class Prompt(BaseModel):
    kind: Literal["ask", "summary", "plan", "explainer"]
    question: str = Field(min_length=1, max_length=1200)
    paper: str
    indexes: list[int] = Field(max_length=12)


_TTS_CACHE: dict[str, bytes] = {}
_RATE_BUCKETS: dict[tuple[int, str], list[float]] = {}


def _rate_limit(uid: int, bucket: str, limit: int = 24, window: float = 60.0):
    now = time.time()
    key = (uid, bucket)
    hits = [t for t in _RATE_BUCKETS.get(key, []) if now - t < window]
    if len(hits) >= limit:
        raise HTTPException(429, "Too many requests. Wait a moment and retry.")
    hits.append(now)
    _RATE_BUCKETS[key] = hits


@app.get("/api/tts/status")
def tts_status():
    return {"enabled": tts_enabled()}


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1400)


@app.post("/api/tts")
def tts_audio(body: SpeechRequest, user=Depends(current)):
    if not tts_enabled():
        raise HTTPException(
            503, "HD voice requires PAPERLOOP_TTS_KEY or PAPERLOOP_API_KEY."
        )
    _rate_limit(user["id"], "tts", limit=30, window=60.0)
    import httpx

    api_key = os.getenv("PAPERLOOP_TTS_KEY") or os.environ["PAPERLOOP_API_KEY"]
    voice_id = os.getenv("PAPERLOOP_TTS_VOICE", "nova")
    model_id = os.getenv("PAPERLOOP_TTS_MODEL", "tts-1")
    cache_key = hashlib.sha256(f"{model_id}:{voice_id}:{body.text}".encode()).hexdigest()
    if cache_key in _TTS_CACHE:
        return Response(_TTS_CACHE[cache_key], media_type="audio/mpeg")
    base = os.getenv(
        "PAPERLOOP_TTS_URL", os.getenv("PAPERLOOP_API_URL", "https://api.openai.com/v1")
    ).rstrip("/")
    try:
        res = httpx.post(
            base + "/audio/speech",
            timeout=25,
            headers={"Authorization": "Bearer " + api_key},
            json={
                "model": model_id,
                "voice": voice_id,
                "input": body.text[:1400],
                "response_format": "mp3",
            },
        )
        res.raise_for_status()
        audio_bytes = res.content
        if len(_TTS_CACHE) > 64:
            _TTS_CACHE.clear()
        _TTS_CACHE[cache_key] = audio_bytes
        return Response(audio_bytes, media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(
            502, "HD voice unavailable. Falling back to browser speech."
        ) from exc


@app.post("/api/uploads/{pid}/explainer")
def regenerate_explainer(
    pid: str, user=Depends(current), db=Depends(database, scope="function")
):
    if not user["email"]:
        raise HTTPException(403, "Sign in to upgrade diagrams with AI.")
    if pid in PAPERS:
        raise HTTPException(400, "Select a private upload.")
    _rate_limit(user["id"], "explainer", limit=10, window=60.0)
    paper = paper_for(pid, db, user)
    indexes = list(range(min(9, len(paper["notes"]))))
    out = generate(
        paper,
        "Create a clear visual explainer covering problem, method, quantitative results, and limitations.",
        indexes,
        "explainer",
    )
    # Keep extracted figure slides alongside AI-generated mechanism slides
    fig_slides = [
        s for s in paper.get("slides", []) if s.get("scene", {}).get("type") == "figure"
    ][:2]
    merged = [out["slides"][0], *fig_slides, *out["slides"][1:]]
    updated = {**paper, "slides": merged, "seconds": len(merged) * 10, "aiEnhanced": True}
    db.execute(
        "UPDATE uploads SET data=? WHERE uid=? AND id=?",
        (json.dumps(updated), user["id"], pid),
    )
    return updated


@app.post("/api/generate")
def ai(body: Prompt, user=Depends(current), db=Depends(database, scope="function")):
    if not user["email"]:
        raise HTTPException(403, "Sign in to use the connected model.")
    _rate_limit(user["id"], "generate", limit=20, window=60.0)
    p = paper_for(body.paper, db, user)
    if body.paper in PAPERS:
        p = {**p, "notes": p["notes"] + cached(p)}
    return generate(p, body.question, body.indexes, body.kind)


# ── Deep ~10-minute Interactive Lecture Pipeline (async jobs + SQLite cache) ──

def _set_lecture_state(pid: str, uid: int, status: str, progress: int, stage: str, error: str = "", lecture_obj=None):
    with connect() as db:
        db.execute(
            """INSERT INTO lectures (pid, uid, status, progress, stage, error, lecture_json, updated)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(pid) DO UPDATE SET
                 status=excluded.status, progress=excluded.progress, stage=excluded.stage,
                 error=excluded.error,
                 lecture_json=COALESCE(excluded.lecture_json, lectures.lecture_json),
                 updated=excluded.updated""",
            (
                pid,
                uid,
                status,
                progress,
                stage,
                error,
                json.dumps(lecture_obj) if lecture_obj is not None else None,
                time.time(),
            ),
        )


def _run_lecture_job(pid: str, uid: int, is_public: bool):
    try:
        _set_lecture_state(pid, uid, "running", 10, "Parsing paper structure & sections")
        raw_pdf = None
        paper_dict = None
        if is_public:
            paper_dict = dict(PAPERS[pid])
            extra_notes = cached(paper_dict)
            if extra_notes:
                paper_dict["notes"] = list(paper_dict.get("notes") or []) + extra_notes
        else:
            with connect() as db:
                row = db.execute("SELECT data, pdf FROM uploads WHERE uid=? AND id=?", (uid, pid)).fetchone()
                if not row:
                    _set_lecture_state(pid, uid, "error", 0, "Failed", "Uploaded PDF not found.")
                    return
                paper_dict = json.loads(row["data"])
                raw_pdf = row["pdf"]

        _set_lecture_state(pid, uid, "running", 26, "Extracting equations, tables & concept graph")
        struct = parse_paper_structure(raw_pdf=raw_pdf, title=paper_dict.get("title", ""), paper_dict=paper_dict)

        def on_progress(pct: int, stage: str):
            _set_lecture_state(pid, uid, "running", int(pct), stage)

        lecture = build_deep_lecture(
            pid,
            struct,
            paper_meta=paper_dict,
            use_llm=llm_enabled(),
            progress_cb=on_progress,
        )
        _set_lecture_state(pid, uid, "ready", 100, "Ready", "", lecture)
    except Exception as exc:
        _set_lecture_state(pid, uid, "error", 0, "Generation failed", str(exc)[:240])


class LectureRequest(BaseModel):
    force: bool = False


@app.get("/api/lectures/{pid}")
def get_lecture(pid: str, user=Depends(current), db=Depends(database, scope="function")):
    is_public = pid in PAPERS
    if not is_public:
        paper_for(pid, db, user)
    row = db.execute("SELECT status, progress, stage, error, lecture_json, updated FROM lectures WHERE pid=?", (pid,)).fetchone()
    if not row:
        return {"status": "missing", "progress": 0, "stage": ""}
    if row["status"] == "ready" and row["lecture_json"]:
        lec = json.loads(row["lecture_json"])
        if "coverage" in lec and "cheatSheet" in lec and "mindMap" in lec:
            return {"status": "ready", "progress": 100, "stage": "Ready", "lecture": lec}
        return {"status": "missing", "progress": 0, "stage": ""}
    return {
        "status": row["status"],
        "progress": row["progress"] or 0,
        "stage": row["stage"] or "",
        "error": row["error"] or "",
    }


_FEATURED_LECTURES_CACHE: dict[str, dict] | None = None


def _featured_lecture(pid: str) -> dict | None:
    global _FEATURED_LECTURES_CACHE
    if _FEATURED_LECTURES_CACHE is None:
        fpath = os.path.join(os.path.dirname(os.path.abspath(__file__)), "featured_lectures.json")
        if os.path.exists(fpath):
            try:
                with open(fpath, "r", encoding="utf-8") as f:
                    _FEATURED_LECTURES_CACHE = json.load(f)
            except Exception:
                _FEATURED_LECTURES_CACHE = {}
        else:
            _FEATURED_LECTURES_CACHE = {}
    return _FEATURED_LECTURES_CACHE.get(pid)


@app.post("/api/lectures/{pid}/generate")
def start_lecture(pid: str, body: LectureRequest = LectureRequest(), user=Depends(current), db=Depends(database, scope="function")):
    import threading

    is_public = pid in PAPERS
    if not is_public:
        paper_for(pid, db, user)
    _rate_limit(user["id"], "lecture", limit=12, window=60.0)

    existing = db.execute("SELECT status, progress, stage, lecture_json FROM lectures WHERE pid=?", (pid,)).fetchone()
    if existing and existing["status"] == "ready" and existing["lecture_json"] and not body.force:
        lec = json.loads(existing["lecture_json"])
        if "coverage" in lec and "cheatSheet" in lec and "mindMap" in lec:
            return {"status": "ready", "progress": 100, "stage": "Ready", "lecture": lec}
    if existing and existing["status"] == "running" and not body.force:
        return {"status": "running", "progress": existing["progress"] or 10, "stage": existing["stage"] or "Working"}

    if is_public and not body.force and not llm_enabled():
        pre = _featured_lecture(pid)
        if pre:
            _set_lecture_state(pid, user["id"], "ready", 100, "Ready", "", pre)
            return {"status": "ready", "progress": 100, "stage": "Ready", "lecture": pre}

    _set_lecture_state(pid, user["id"], "queued", 4, "Queued for analysis")
    t = threading.Thread(target=_run_lecture_job, args=(pid, user["id"], is_public), daemon=True, name=f"lecture-{pid}")
    t.start()
    return {"status": "queued", "progress": 4, "stage": "Queued for analysis"}


@app.delete("/api/lectures/{pid}")
def clear_lecture(pid: str, user=Depends(current), db=Depends(database, scope="function")):
    is_public = pid in PAPERS
    if not is_public:
        paper_for(pid, db, user)
    db.execute("DELETE FROM lectures WHERE pid=?", (pid,))
    db.execute("DELETE FROM paper_code_cache WHERE pid=?", (pid,))
    return {"ok": True}


# ── Paper-to-Code Learning Environment (reuses PaperKnowledge + isolated sandbox) ──

def _get_or_build_knowledge(pid: str, user: dict, db) -> dict:
    is_public = pid in PAPERS
    if not is_public:
        paper_for(pid, db, user)
    row = db.execute("SELECT status, lecture_json FROM lectures WHERE pid=?", (pid,)).fetchone()
    if row and row["status"] == "ready" and row["lecture_json"]:
        lec = json.loads(row["lecture_json"])
        if "coverage" in lec and "cheatSheet" in lec and "mindMap" in lec:
            return lec

    raw_pdf = None
    if is_public:
        pre = _featured_lecture(pid)
        if pre:
            _set_lecture_state(pid, user["id"], "ready", 100, "Ready", "", pre)
            return pre
        paper_dict = dict(PAPERS[pid])
        extra_notes = cached(paper_dict)
        if extra_notes:
            paper_dict["notes"] = list(paper_dict.get("notes") or []) + extra_notes
    else:
        up = db.execute("SELECT data, pdf FROM uploads WHERE uid=? AND id=?", (user["id"], pid)).fetchone()
        if not up:
            raise HTTPException(404, "Paper not found.")
        paper_dict = json.loads(up["data"])
        raw_pdf = up["pdf"]

    struct = parse_paper_structure(raw_pdf=raw_pdf, title=paper_dict.get("title", ""), paper_dict=paper_dict)
    lec = build_deep_lecture(pid, struct, paper_meta=paper_dict, use_llm=False)
    _set_lecture_state(pid, user["id"], "ready", 100, "Ready", "", lec)
    return lec


class CodeGenRequest(BaseModel):
    kind: str = "equation"  # equation | architecture | notebook | reproduce
    itemId: str = ""
    level: str = "intermediate"
    force: bool = False


class SandboxRunRequest(BaseModel):
    code: str
    params: dict = {}


@app.get("/api/code/{pid}/bundle")
def get_code_bundle(pid: str, level: str = "intermediate", user=Depends(current), db=Depends(database, scope="function")):
    from .paper_to_code import (
        VALID_LEVELS,
        _architecture_components,
        build_reproduction_guide,
    )

    lvl = level if level in VALID_LEVELS else "intermediate"
    lec = _get_or_build_knowledge(pid, user, db)
    comps = _architecture_components(lec)
    repro = build_reproduction_guide(lec, lvl)
    usage_row = db.execute(
        "SELECT COALESCE(SUM(tokens_used), 0) AS toks, COALESCE(SUM(cost_usd), 0.0) AS cost FROM paper_code_cache WHERE pid=?",
        (pid,),
    ).fetchone()
    return {
        "paperId": pid,
        "title": lec.get("title"),
        "domain": lec.get("domain"),
        "equations": lec.get("equations") or [],
        "components": comps,
        "algorithms": lec.get("algorithms") or [],
        "reproduction": repro,
        "aiMode": (lec.get("verification") or {}).get("aiMode", "Deterministic Source Extraction"),
        "tokensUsed": int(usage_row["toks"]) if usage_row else 0,
        "estimatedCostUsd": round(float(usage_row["cost"]), 6) if usage_row else 0.0,
    }


@app.post("/api/code/{pid}/generate")
def generate_paper_code(pid: str, body: CodeGenRequest, user=Depends(current), db=Depends(database, scope="function")):
    from .paper_to_code import (
        VALID_LEVELS,
        build_algorithm_notebook,
        build_architecture_code,
        build_equation_code,
        build_reproduction_guide,
    )

    lvl = body.level if body.level in VALID_LEVELS else "intermediate"
    kind = body.kind if body.kind in ("equation", "architecture", "notebook", "reproduce") else "equation"
    item_id = body.itemId or "default"

    if not body.force:
        row = db.execute(
            "SELECT payload FROM paper_code_cache WHERE pid=? AND kind=? AND item_id=? AND level=?",
            (pid, kind, item_id, lvl),
        ).fetchone()
        if row and row["payload"]:
            return {"cached": True, **json.loads(row["payload"])}

    _rate_limit(user["id"], "paper_code", limit=30, window=60.0)
    lec = _get_or_build_knowledge(pid, user, db)

    if kind == "equation":
        out = build_equation_code(lec, item_id if item_id != "default" else None, lvl, use_llm=llm_enabled())
    elif kind == "architecture":
        out = build_architecture_code(lec, item_id if item_id != "default" else None, lvl)
    elif kind == "notebook":
        out = build_algorithm_notebook(lec, item_id if item_id != "default" else None, lvl)
    else:
        out = build_reproduction_guide(lec, lvl)

    db.execute(
        """INSERT INTO paper_code_cache (pid, kind, item_id, level, payload, verification_status, tokens_used, cost_usd, updated)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(pid, kind, item_id, level) DO UPDATE SET
             payload=excluded.payload, verification_status=excluded.verification_status,
             tokens_used=excluded.tokens_used, cost_usd=excluded.cost_usd, updated=excluded.updated""",
        (
            pid,
            kind,
            item_id,
            lvl,
            json.dumps(out),
            out.get("verificationStatus", "syntax_checked"),
            int(out.get("tokensUsed") or 0),
            float(out.get("estimatedCostUsd") or 0.0),
            time.time(),
        ),
    )
    return {"cached": False, **out}


@app.post("/api/code/run")
def run_code_sandbox(body: SandboxRunRequest, user=Depends(current)):
    from .paper_to_code import run_sandboxed_python

    _rate_limit(user["id"], "sandbox_run", limit=30, window=60.0)
    if len(body.code or "") > 25000:
        raise HTTPException(400, "Code exceeds maximum sandbox size (25 KB).")
    return run_sandboxed_python(body.code, body.params)


app.mount(
    "/",
    StaticFiles(directory=ROOT.parent / "frontend/dist", html=True, check_dir=False),
    name="app",
)

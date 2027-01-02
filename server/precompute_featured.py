"""Pre-generate PaperKnowledge JSON (and optionally fetch real arXiv PDFs & figures) for the 8 curated papers."""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server.app import PAPERS, cached  # noqa: E402
from server.lecture_engine import build_deep_lecture  # noqa: E402
from server.paper_parser import parse_paper_structure  # noqa: E402

PDF_CACHE = ROOT / "server" / "index"
FIG_PUBLIC = ROOT / "frontend" / "public" / "featured-figures"


def fetch_pdf_bytes(arxiv_id: str) -> bytes | None:
    if not re.fullmatch(r"[0-9]{4}\.[0-9]{4,5}", arxiv_id or ""):
        return None
    PDF_CACHE.mkdir(parents=True, exist_ok=True)
    cached_pdf = PDF_CACHE / f"{arxiv_id}.pdf"
    if cached_pdf.exists() and cached_pdf.stat().st_size > 10000:
        return cached_pdf.read_bytes()
    try:
        res = httpx.get(
            f"https://arxiv.org/pdf/{arxiv_id}",
            timeout=45.0,
            follow_redirects=True,
            headers={"User-Agent": "Paperloop/1.0"},
        )
        res.raise_for_status()
        if len(res.content) > 10000 and res.content[:4] == b"%PDF":
            cached_pdf.write_bytes(res.content)
            return res.content
    except Exception as exc:
        print(f"  [warn] could not fetch {arxiv_id}: {exc}")
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch-pdfs", action="store_true", help="Download arXiv PDFs and extract real figures/tables")
    args = parser.parse_args()

    out: dict[str, dict] = {}
    for pid, base in PAPERS.items():
        paper_dict = dict(base)
        extra_notes = cached(paper_dict)
        if extra_notes:
            paper_dict["notes"] = list(paper_dict.get("notes") or []) + extra_notes

        raw_pdf = None
        if args.fetch_pdfs:
            raw_pdf = fetch_pdf_bytes(paper_dict.get("arxiv", ""))
            if raw_pdf:
                print(f"[{pid}] Using real arXiv PDF ({len(raw_pdf)//1024} KB)")
                time.sleep(1.0)

        struct = parse_paper_structure(
            raw_pdf=raw_pdf,
            title=paper_dict.get("title", ""),
            paper_dict=paper_dict,
        )

        # Persist extracted figure images to frontend/public/featured-figures/{pid}/ so both FastAPI and Vercel serve them
        if raw_pdf and struct.get("figures"):
            fig_dir = FIG_PUBLIC / pid
            fig_dir.mkdir(parents=True, exist_ok=True)
            for fig in struct["figures"]:
                img_bytes = fig.get("imageBytes")
                if img_bytes:
                    ext = "png" if img_bytes[:8] == b"\x89PNG\r\n\x1a\n" else "jpg"
                    fname = f"{fig['id']}.{ext}"
                    (fig_dir / fname).write_bytes(img_bytes)
                    fig["imageUrl"] = f"/featured-figures/{pid}/{fname}"

        lec = build_deep_lecture(pid, struct, paper_meta=paper_dict, use_llm=False)
        out[pid] = lec
        print(
            f"  -> {pid}: {lec['chapterCount']} chapters, "
            f"{len(lec['figures'])} figs, {len(lec['tables'])} tables, {len(lec['equations'])} eqs"
        )

    dest = ROOT / "server" / "featured_lectures.json"
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(out, f)
    print(f"Pre-computed {len(out)} featured lectures -> {dest}")


if __name__ == "__main__":
    main()

"""Optional local search corpus, built from the eight fixed arXiv IDs."""

import json
import os
import re
import time
from pathlib import Path

import httpx

from .study import extract_pdf

BASE = Path(__file__).resolve().parent
CACHE = Path(os.getenv("PAPERLOOP_INDEX", BASE / "index"))


def cached(paper):
    path = CACHE / (paper["id"] + ".json")
    if path.is_file():
        return json.loads(path.read_text("utf-8"))
    return []


def index_catalog():
    CACHE.mkdir(parents=True, exist_ok=True)
    for p in json.loads((BASE / "data/papers.json").read_text("utf-8")):
        key = p["arxiv"]
        if not re.fullmatch(r"[0-9]{4}\.[0-9]{4,5}", key):
            continue
        if cached(p):
            print("Already indexed", p["short"])
            continue
        try:
            source = CACHE / (key + ".pdf")
            if source.exists():
                data = source.read_bytes()
            else:
                time.sleep(3)
                res = httpx.get(
                    "https://arxiv.org/pdf/" + key, timeout=60, follow_redirects=True
                )
                res.raise_for_status()
                data = res.content
            excerpts = extract_pdf(data, p["title"])["notes"]
            for item in excerpts:
                item["label"] = "Excerpt"
                item["ref"] = "arXiv excerpt"
            target = CACHE / (p["id"] + ".json")
            staging = target.with_suffix(".tmp")
            staging.write_text(json.dumps(excerpts, ensure_ascii=False), "utf-8")
            staging.replace(target)
            print(p["short"], len(excerpts), "excerpts")
        except Exception as exc:
            print(
                f"Could not index {key} ({type(exc).__name__}). Continuing with the bundled notes."
            )


if __name__ == "__main__":
    index_catalog()

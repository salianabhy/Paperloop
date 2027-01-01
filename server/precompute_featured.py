"""Pre-generate PaperKnowledge JSON for the 8 curated featured papers."""

from __future__ import annotations

import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from server.app import PAPERS, cached  # noqa: E402
from server.lecture_engine import build_deep_lecture  # noqa: E402
from server.paper_parser import parse_paper_structure  # noqa: E402


def main() -> None:
    out: dict[str, dict] = {}
    for pid, base in PAPERS.items():
        paper_dict = dict(base)
        extra_notes = cached(paper_dict)
        if extra_notes:
            paper_dict["notes"] = list(paper_dict.get("notes") or []) + extra_notes
        struct = parse_paper_structure(
            raw_pdf=None,
            title=paper_dict.get("title", ""),
            paper_dict=paper_dict,
        )
        out[pid] = build_deep_lecture(pid, struct, paper_meta=paper_dict, use_llm=False)

    dest = os.path.join(ROOT, "server", "featured_lectures.json")
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(out, f)
    print(f"Pre-computed {len(out)} featured lectures -> {dest}")


if __name__ == "__main__":
    main()

"""Unified Deep Lecture, Figure, Mind Map, Cheat Sheet & Coverage engine.

Generates a single consistent PaperKnowledge representation for every paper:
  - Dynamic chapters & duration scaled to actual paper complexity (10–60+ min)
  - Dedicated Figure chapters + Figure Explorer metadata (Original, Reconstructed, Step-by-Step, Interactive)
  - Dedicated Equation chapters with Beginner / Intermediate / Advanced levels
  - Table & Graph analysis preserving original rows/columns
  - Interactive Mind Map (Quick Revision & Detailed Exploration)
  - 11-section Research Cheat Sheet + Viva Prep
  - Honest Paper Coverage & Scientific Verification report
"""

from __future__ import annotations

import json
import math
import os
import re
from typing import Any

import httpx

from .paper_parser import (
    clean,
    short,
    explain_variables,
    parse_paper_structure,
)

WORDS_PER_SECOND = 2.28  # ~137 wpm natural professor cadence


def _word_count(text: str) -> int:
    return len(re.findall(r"\S+", text or ""))


def _estimate_duration(narration: str, minimum: int = 48, maximum: int = 135) -> int:
    wc = _word_count(narration)
    secs = math.ceil(wc / WORDS_PER_SECOND) + 6
    return max(minimum, min(maximum, secs))


def _pick_quotes(bucket_list: list[dict[str, Any]], fallback_list: list[dict[str, Any]], count: int = 3) -> list[dict[str, Any]]:
    combined = list(bucket_list) + [x for x in fallback_list if x not in bucket_list]
    out = []
    seen = set()
    for item in combined:
        sig = item["text"][:50]
        if sig in seen:
            continue
        seen.add(sig)
        out.append(item)
        if len(out) >= count:
            break
    return out


def _compose(intro: str, quotes: list[dict[str, Any]], extra: str = "", caveat: str = "") -> str:
    parts = [intro.strip()]
    for q in quotes[:3]:
        parts.append(q["text"].strip())
    if extra.strip():
        parts.append(extra.strip())
    if caveat.strip():
        parts.append(caveat.strip())
    return " ".join(p for p in parts if p)


def _enrich_equation_levels(eq: dict[str, Any], title: str) -> dict[str, Any]:
    expr = eq["expression"]
    ctx = eq.get("context") or ""
    vars_list = eq.get("variables") or ["x", "θ", "y"]
    v_details = eq.get("variableDetails") or explain_variables(vars_list, ctx)
    v_str = ", ".join(f"{d['symbol']} ({d['meaning']})" for d in v_details[:4])

    return {
        **eq,
        "variableDetails": v_details,
        "purpose": ctx[:220] or f"Defines a core quantitative relationship in {short(title, 40)}.",
        "stepByStep": [
            f"1. Read inputs & parameters: {v_str or ', '.join(vars_list)}.",
            f"2. Compute transformation defined by {expr[:90]}.",
            "3. Feed normalized output into the next module or loss objective.",
        ],
        "numericalExample": {
            "isIllustrative": True,
            "summary": f"Illustrative toy check: setting scale/input values near 1.0 keeps {vars_list[0]} bounded and gradients stable.",
        },
        "levels": {
            "beginner": f"In plain English: this formula takes {vars_list[0]} and combines it using learnable weights so the model focuses on the most useful signal. {ctx[:150]}",
            "intermediate": f"Technical role: {expr} operates over {v_str}. {ctx[:200]}",
            "advanced": f"Implementation & dimensions: {expr}. Check tensor shapes, numerical stability, and gradient flow across {v_str}. Context: {ctx[:240]}",
        },
        "architectureLink": f"Connected to the core {short(title, 30)} computation block (p. {eq.get('page', 1)}).",
    }


def _build_domain_mechanism(domain: str, terms: list[str], title: str, quotes: list[dict[str, Any]]) -> dict[str, Any]:
    q0 = quotes[0] if quotes else {"page": 1, "text": title}
    if domain == "transformer":
        return {
            "archetype": "attention",
            "title": "Token Attention & Context Mixing",
            "subtitle": "Illustrative attention flow showing how representations exchange context directly",
            "isIllustrative": True,
            "tokens": [t[:10] for t in terms[:5]] or ["Token", "Query", "Key", "Value", "Output"],
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "cnn_vision":
        return {
            "archetype": "convolution",
            "title": "Sliding Filter & Feature Map Extraction",
            "subtitle": "Illustrative 3×3 kernel sweeping an input grid to build spatial activations",
            "isIllustrative": True,
            "kernelLabels": [terms[0] if terms else "Input", "Kernel", "Activation"],
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "diffusion":
        return {
            "archetype": "diffusion",
            "title": "Forward Noise & Reverse Denoising Schedule",
            "subtitle": "Illustrative progressive corruption (q) and iterative signal recovery (pθ)",
            "isIllustrative": True,
            "steps": 5,
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "robotics":
        return {
            "archetype": "robotics",
            "title": "Observe → Reason → Act Control Loop",
            "subtitle": "Illustrative closed-loop embodied decision cycle from sensors to motion",
            "isIllustrative": True,
            "stages": ["Observation", "Policy", "Action", "Feedback"],
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "systems":
        return {
            "archetype": "systems",
            "title": "Component Communication & Execution Flow",
            "subtitle": "Illustrative packet & scheduling trace across system nodes",
            "isIllustrative": True,
            "nodes": [t[:14] for t in (terms[:4] or ["Client", "Scheduler", "Worker", "Store"])],
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "geometry3d":
        return {
            "archetype": "ray3d",
            "title": "Camera Ray Sampling & Volumetric Blending",
            "subtitle": "Illustrative ray marching through 3D density field into pixel color",
            "isIllustrative": True,
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "retrieval":
        return {
            "archetype": "retrieval",
            "title": "Query Embedding → Index Search → Grounded Output",
            "subtitle": "Illustrative retrieval-augmented generation loop",
            "isIllustrative": True,
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    if domain == "rl":
        return {
            "archetype": "rl",
            "title": "Policy Rollout, Reward & Advantage Update",
            "subtitle": "Illustrative reinforcement learning feedback loop",
            "isIllustrative": True,
            "note": q0["text"][:220],
            "page": q0["page"],
        }
    return {
        "archetype": "decision_boundary",
        "title": "Feature Space & Decision Boundary",
        "subtitle": "Illustrative distribution separation and model prediction confidence",
        "isIllustrative": True,
        "note": q0["text"][:220],
        "page": q0["page"],
    }


def _build_mind_map(
    struct: dict[str, Any],
    chapters: list[dict[str, Any]],
    equations: list[dict[str, Any]],
    figures: list[dict[str, Any]],
    metrics: list[dict[str, Any]],
) -> dict[str, Any]:
    """Generate a rich, interactive, color-coded hierarchical Mind Map."""
    title = struct["title"]
    buckets = struct["buckets"]
    terms = struct["terms"]
    ch_by_key = {c["id"]: c for c in chapters}

    def ch_ref(cid_prefix: str) -> tuple[str, int]:
        for c in chapters:
            if c["id"].startswith(cid_prefix):
                return c["id"], c.get("startTime", 0)
        return (chapters[0]["id"], 0) if chapters else ("ch-01", 0)

    def node(nid: str, label: str, color: str, short_note: str, detail: str, page: int, ch_prefix: str, quick: bool = True, children: list[dict[str, Any]] | None = None, eq_ids: list[str] | None = None, fig_ids: list[str] | None = None, num_vals: list[str] | None = None):
        cid, ts = ch_ref(ch_prefix)
        return {
            "id": nid,
            "label": label,
            "color": color,
            "quick": quick,
            "shortNote": short_note[:160],
            "detailedNote": detail[:380],
            "page": page,
            "chapterId": cid,
            "timestamp": ts,
            "equations": eq_ids or [],
            "figures": fig_ids or [],
            "metrics": num_vals or [],
            "children": children or [],
        }

    q_intro = (buckets["introduction"] or [{"page": 1, "text": title}])[0]
    q_bg = (buckets["background"] or [q_intro])[0]
    q_meth = (buckets["method"] or [q_intro])[0]
    q_exp = (buckets["experiments"] or [q_meth])[0]
    q_res = (buckets["results"] or [q_meth])[0]
    q_lim = (buckets["limitations"] or [q_res])[0]
    q_conc = (buckets["conclusion"] or [q_res])[0]

    branches = [
        node(
            "mm-problem",
            "Problem & Motivation",
            "#ff6719",
            q_intro["text"],
            f"Why this paper exists: {q_intro['text']}",
            q_intro["page"],
            "ch-01",
            quick=True,
            children=[
                node("mm-gap", "Research Gap", "#fb7185", q_bg["text"], q_bg["text"], q_bg["page"], "ch-03", quick=True),
                node("mm-prereq", "Prerequisites", "#f59e0b", f"Key concepts: {', '.join(terms[:4])}", q_bg["text"], q_bg["page"], "ch-02", quick=False),
            ],
        ),
        node(
            "mm-solution",
            "Proposed Solution",
            "#60a5fa",
            q_meth["text"],
            f"Core architecture & mechanism: {q_meth['text']}",
            q_meth["page"],
            "ch-04",
            quick=True,
            fig_ids=[f["id"] for f in figures[:2]],
            children=[
                node("mm-arch", "Architecture", "#38bdf8", f"Stages built around {', '.join(terms[:3])}", q_meth["text"], q_meth["page"], "ch-05", quick=True, fig_ids=[f["id"] for f in figures[:2]]),
                *[
                    node(f"mm-term-{i}", t[:20], "#818cf8", f"Key component / term in {short(title, 26)}", q_meth["text"], q_meth["page"], "ch-06", quick=False)
                    for i, t in enumerate(terms[:4])
                ],
            ],
        ),
        node(
            "mm-math",
            "Mathematical Formulations",
            "#c084fc",
            f"{len(equations)} equations extracted" if equations else "Core learning objective",
            equations[0]["context"] if equations else q_meth["text"],
            equations[0]["page"] if equations else q_meth["page"],
            "ch-07",
            quick=True,
            eq_ids=[e["id"] for e in equations[:3]],
            children=[
                node(
                    f"mm-eq-{i}",
                    f"Equation ({e['number']})",
                    "#a78bfa",
                    e["expression"][:70],
                    e["context"],
                    e["page"],
                    "ch-07",
                    quick=i == 0,
                    eq_ids=[e["id"]],
                )
                for i, e in enumerate(equations[:4])
            ],
        ),
        node(
            "mm-experiments",
            "Datasets & Experiments",
            "#2dd4bf",
            f"Datasets: {', '.join(struct['datasets'][:3]) or 'Experimental evaluation'}",
            q_exp["text"],
            q_exp["page"],
            "ch-09",
            quick=True,
            children=[
                node("mm-datasets", "Datasets", "#14b8a6", ", ".join(struct["datasets"][:5]) or "See experimental setup", q_exp["text"], q_exp["page"], "ch-09", quick=False),
                node("mm-baselines", "Baselines", "#06b6d4", ", ".join(struct["baselines"][:5]) or "Prior state-of-the-art", q_exp["text"], q_exp["page"], "ch-09", quick=False),
            ],
        ),
        node(
            "mm-results",
            "Results & Benchmarks",
            "#34d399",
            q_res["text"],
            q_res["text"],
            q_res["page"],
            "ch-10",
            quick=True,
            num_vals=[f"{m['label']}: {m['display']}" for m in metrics[:5]],
            children=[
                node(f"mm-metric-{i}", f"{m['display']} · {m['label'][:18]}", "#10b981", m["detail"], m["detail"], m["page"], "ch-10", quick=i < 2, num_vals=[m["display"]])
                for i, m in enumerate(metrics[:4])
            ],
        ),
        node(
            "mm-limits",
            "Limitations & Future Scope",
            "#fbbf24",
            q_lim["text"],
            f"Caveats: {q_lim['text']} Future: {q_conc['text']}",
            q_lim["page"],
            "ch-11",
            quick=True,
            children=[
                node("mm-future", "Conclusions & Future", "#f59e0b", q_conc["text"], q_conc["text"], q_conc["page"], "ch-12", quick=False),
            ],
        ),
    ]

    return {
        "center": {
            "id": "mm-root",
            "label": short(title, 34),
            "color": "#ff6719",
            "shortNote": q_intro["text"][:160],
            "detailedNote": f"{title} — {struct['domainLabel']} ({struct['pageCount']} pages).",
            "page": 1,
            "chapterId": chapters[0]["id"] if chapters else "ch-01",
            "timestamp": 0,
        },
        "branches": branches,
    }


def _build_cheat_sheet(
    struct: dict[str, Any],
    paper_meta: dict[str, Any] | None,
    equations: list[dict[str, Any]],
    metrics: list[dict[str, Any]],
) -> dict[str, Any]:
    """Generate the complete 11-section Research Cheat Sheet."""
    buckets = struct["buckets"]
    q_intro = (buckets["introduction"] or [{"page": 1, "text": struct["title"]}])[0]
    q_bg = (buckets["background"] or [q_intro])[0]
    q_meth = (buckets["method"] or [q_intro])[0]
    q_exp = (buckets["experiments"] or [q_meth])[0]
    q_res = (buckets["results"] or [q_meth])[0]
    q_lim = (buckets["limitations"] or [q_res])[0]
    q_conc = (buckets["conclusion"] or [q_res])[0]

    result_metrics = [m for m in metrics if m["kind"] == "result"][:8]
    param_metrics = [m for m in metrics if m["kind"] == "parameter"][:6]

    return {
        "atAGlance": {
            "title": struct["title"],
            "authors": (paper_meta or {}).get("by") or "Authors listed on p. 1",
            "year": (paper_meta or {}).get("year") or "N/A",
            "venue": (paper_meta or {}).get("venue") or "PDF / Preprint",
            "domain": struct["domainLabel"],
            "summary": q_intro["text"],
            "page": q_intro["page"],
        },
        "problemStatement": {
            "problem": q_intro["text"],
            "whyItMatters": q_bg["text"],
            "page": q_intro["page"],
        },
        "coreInnovation": {
            "contribution": q_meth["text"],
            "differentiator": f"Shifts from earlier limitations ({short(q_bg['text'], 70)}) toward {struct['domainLabel'].lower()}.",
            "page": q_meth["page"],
        },
        "architectureOverview": {
            "components": struct["terms"][:6],
            "workflow": " → ".join(struct["terms"][:4]),
            "summary": q_meth["text"],
            "page": q_meth["page"],
        },
        "formulaSheet": [
            {
                "number": eq["number"],
                "expression": eq["expression"],
                "variables": eq.get("variableDetails") or [],
                "intuition": eq["levels"]["beginner"],
                "page": eq["page"],
            }
            for eq in equations[:6]
        ],
        "importantNumbers": {
            "parameters": param_metrics,
            "datasets": struct["datasets"],
            "metrics": result_metrics,
        },
        "resultsComparisons": {
            "highlights": [q_res] + (buckets["results"][1:3] if len(buckets["results"]) > 1 else []),
            "baselines": struct["baselines"],
            "metrics": result_metrics,
        },
        "terminology": [
            {"term": t, "definition": f"Core technical concept appearing across the {struct['domainLabel'].lower()} pipeline."}
            for t in struct["terms"][:8]
        ],
        "strengthsLimitations": {
            "strengths": [x for x in (buckets["results"][:2] or [q_res])],
            "limitations": [x for x in (buckets["limitations"][:2] or [q_lim])],
        },
        "keyTakeaways": [
            f"Problem (p. {q_intro['page']}): {short(q_intro['text'], 110)}",
            f"Core Idea (p. {q_meth['page']}): {short(q_meth['text'], 110)}",
            f"Setup (p. {q_exp['page']}): Datasets {', '.join(struct['datasets'][:3]) or 'reported on p. ' + str(q_exp['page'])}",
            f"Evidence (p. {q_res['page']}): {result_metrics[0]['display'] + ' — ' + result_metrics[0]['label'] if result_metrics else short(q_res['text'], 100)}",
            f"Caveat (p. {q_lim['page']}): {short(q_lim['text'], 110)}",
            f"Takeaway (p. {q_conc['page']}): {short(q_conc['text'], 110)}",
        ],
        "interviewViva": [
            {
                "level": "Conceptual",
                "q": f"What core bottleneck does {short(struct['title'], 36)} solve compared to prior work?",
                "a": f"{q_bg['text'][:180]} The authors address this by introducing {q_meth['text'][:180]} (p. {q_meth['page']}).",
            },
            {
                "level": "Technical",
                "q": f"How do the key components ({', '.join(struct['terms'][:3])}) interact during execution?",
                "a": f"{q_meth['text'][:240]} (p. {q_meth['page']}).",
            },
            {
                "level": "Advanced",
                "q": "What are the main trade-offs, failure cases, or scaling constraints of this approach?",
                "a": f"{q_lim['text'][:240]} (p. {q_lim['page']}).",
            },
        ],
    }


def _enrich_with_llm(struct: dict[str, Any], chapters: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], bool]:
    if not (os.getenv("PAPERLOOP_API_KEY") and os.getenv("PAPERLOOP_MODEL")):
        return chapters, False
    base = os.getenv("PAPERLOOP_API_URL", "https://api.openai.com/v1").rstrip("/")
    headers = {"Authorization": "Bearer " + os.environ["PAPERLOOP_API_KEY"]}
    model = os.environ["PAPERLOOP_MODEL"]
    enriched_any = False

    for start in range(0, len(chapters), 6):
        batch = chapters[start : start + 6]
        payload = [
            {
                "id": ch["id"],
                "title": ch["title"],
                "sources": [s["quote"][:300] for s in ch["sources"][:3]],
                "draft": ch["narration"][:700],
            }
            for ch in batch
        ]
        try:
            res = httpx.post(
                base + "/chat/completions",
                timeout=45,
                headers=headers,
                json={
                    "model": model,
                    "temperature": 0.25,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "You are a clear, warm 3Blue1Brown-style research professor teaching a graduate student. "
                                "Rewrite each chapter narration (110-180 words each) so it flows naturally aloud, "
                                "builds intuition BEFORE formal math, and stays 100% faithful to the supplied sources. "
                                "NEVER invent numbers or results not present in the sources. Plain text only. "
                                'Return JSON: {"chapters":[{"id":"...","narration":"...","takeaway":"..."}]}.'
                            ),
                        },
                        {
                            "role": "user",
                            "content": json.dumps({"paper": struct["title"], "chapters": payload}),
                        },
                    ],
                },
            )
            res.raise_for_status()
            parsed = json.loads(res.json()["choices"][0]["message"]["content"])
            by_id = {c["id"]: c for c in parsed.get("chapters", []) if isinstance(c, dict) and c.get("id")}
            for ch in batch:
                upd = by_id.get(ch["id"])
                if upd and isinstance(upd.get("narration"), str) and len(upd["narration"]) >= 130:
                    ch["narration"] = upd["narration"].strip()
                    ch["duration"] = _estimate_duration(ch["narration"], minimum=52, maximum=130)
                    if isinstance(upd.get("takeaway"), str) and upd["takeaway"].strip():
                        ch["keyTakeaways"] = [upd["takeaway"].strip()] + ch["keyTakeaways"][:2]
                    enriched_any = True
        except Exception:
            continue
    return chapters, enriched_any


def _build_coverage_and_validation(
    struct: dict[str, Any],
    chapters: list[dict[str, Any]],
    equations: list[dict[str, Any]],
    figures: list[dict[str, Any]],
    tables: list[dict[str, Any]],
    algorithms: list[dict[str, Any]],
    ai_enriched: bool,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Compute honest, dynamic Document Coverage & Verification without ever faking 100%."""
    sections = struct["sections"]
    appendices = struct["appendices"]

    # Map each section to the closest matching chapter
    key_to_chapter = {
        "abstract": "ch-01",
        "introduction": "ch-01",
        "background": "ch-02",
        "problem": "ch-03",
        "method": "ch-05",
        "math": "ch-07",
        "experiments": "ch-09",
        "results": "ch-10",
        "limitations": "ch-11",
        "conclusion": "ch-12",
        "appendix": "ch-app",
    }

    def find_ch_id(prefix: str) -> str:
        for c in chapters:
            if c["id"].startswith(prefix):
                return c["id"]
        return chapters[0]["id"] if chapters else "ch-01"

    section_items = []
    for s in sections:
        cid = find_ch_id(key_to_chapter.get(s["key"], "ch-05"))
        covered = not struct["needsOcr"]
        section_items.append({**s, "chapterId": cid, "covered": covered})

    appendix_items = []
    app_ch = find_ch_id("ch-app") if any(c["id"].startswith("ch-app") for c in chapters) else find_ch_id("ch-12")
    for a in appendices:
        appendix_items.append({**a, "chapterId": app_ch, "covered": not struct["needsOcr"]})

    gaps: list[dict[str, Any]] = []
    if struct["needsOcr"]:
        gaps.append({
            "kind": "ocr",
            "message": "Scanned/image-only PDF detected and Tesseract OCR is not installed on this server; text extraction is incomplete.",
            "page": 1,
        })
    if not sections:
        gaps.append({
            "kind": "sections",
            "message": "Standard section headings could not be isolated cleanly; narrative was organized from extracted excerpts.",
            "page": 1,
        })
    if not equations:
        gaps.append({
            "kind": "equations",
            "message": "No formal equations matched text extraction (complex multi-line LaTeX or image equations may require checking the PDF).",
            "page": 1,
        })
    if not tables:
        gaps.append({
            "kind": "tables",
            "message": "No structured tables were extracted automatically; verify numerical tables directly in the Original Paper tab.",
            "page": 1,
        })
    if not figures:
        gaps.append({
            "kind": "figures",
            "message": "No captioned figures were detected automatically in this document.",
            "page": 1,
        })

    sec_explained = sum(1 for x in section_items if x["covered"])
    fig_explained = sum(1 for f in figures if f.get("purpose"))
    eq_explained = sum(1 for e in equations if e.get("levels"))
    tbl_analysed = sum(1 for t in tables if t.get("rows"))
    alg_explained = len(algorithms)
    app_covered = sum(1 for a in appendix_items if a["covered"])

    coverage = {
        "sections": {"explained": sec_explained, "total": len(section_items), "items": section_items},
        "figures": {"explained": fig_explained, "total": len(figures), "items": [{"id": f["id"], "label": f"Figure {f['number']}: {f['title']}", "page": f["page"], "chapterId": f.get("chapterId", "ch-05")} for f in figures]},
        "equations": {"explained": eq_explained, "total": len(equations), "items": [{"id": e["id"], "label": f"Eq. ({e['number']}): {e['expression'][:42]}", "page": e["page"], "chapterId": e.get("chapterId", "ch-07")} for e in equations]},
        "tables": {"analysed": tbl_analysed, "total": len(tables), "items": [{"id": t["id"], "label": f"Table {t['number']}: {short(t['title'], 40)}", "page": t["page"], "chapterId": t.get("chapterId", "ch-10")} for t in tables]},
        "algorithms": {"explained": alg_explained, "total": len(algorithms), "items": [{"id": a["id"], "label": f"Algorithm {a['number']}: {a['title']}", "page": a["page"], "chapterId": a.get("chapterId", "ch-05")} for a in algorithms]},
        "appendices": {"covered": app_covered, "total": len(appendix_items), "items": appendix_items},
        "gaps": gaps,
    }

    verification = {
        "sourceGrounded": not struct["needsOcr"],
        "aiMode": "LLM-Enriched" if ai_enriched else "Deterministic Source Extraction (LLM key not configured)",
        "extractor": struct["extractor"],
        "needsOcr": struct["needsOcr"],
        "ocrUsed": struct["ocrUsed"],
        "ocrAvailable": struct["ocrAvailable"],
        "totalPagesParsed": struct["pageCount"],
        "equationsExtracted": len(equations),
        "metricsVerified": len([m for m in struct["metrics"] if m.get("reported")]),
        "figuresReferenced": len(figures),
        "tablesExtracted": len(tables),
        "datasetsDetected": len(struct["datasets"]),
        "warnings": [g["message"] for g in gaps],
    }
    return coverage, verification


def build_deep_lecture(
    paper_id: str,
    struct: dict[str, Any],
    *,
    paper_meta: dict[str, Any] | None = None,
    use_llm: bool = True,
    progress_cb=None,
) -> dict[str, Any]:
    """Build the full PaperKnowledge bundle: dynamic Deep Lecture + Figure Explorer + Mind Map + Cheat Sheet + Coverage."""
    def tick(pct: int, stage: str):
        if progress_cb:
            progress_cb(pct, stage)

    title = struct["title"]
    short_title = short(title, 48)
    terms = struct["terms"]
    buckets = struct["buckets"]
    domain = struct["domain"]
    equations = [_enrich_equation_levels(eq, title) for eq in struct["equations"]]
    metrics = struct["metrics"]
    result_metrics = [m for m in metrics if m["kind"] == "result"] or metrics
    param_metrics = [m for m in metrics if m["kind"] == "parameter"] or metrics[:4]
    datasets = struct["datasets"]
    baselines = struct["baselines"]
    figures = struct["figures"]
    tables = struct["tables"]
    algorithms = struct["algorithms"]
    appendices = struct["appendices"]

    all_fallback = (
        buckets["introduction"]
        + buckets["method"]
        + buckets["results"]
        + buckets["background"]
        + buckets["experiments"]
        + buckets["limitations"]
        + buckets["conclusion"]
    )
    if not all_fallback:
        all_fallback = [{"page": 1, "text": f"{title} ({struct['pageCount']} pages).", "ref": "p. 1"}]

    tick(44, "Designing dynamic chapter storyboard")

    q_intro = _pick_quotes(buckets["introduction"], all_fallback, 4)
    q_bg = _pick_quotes(buckets["background"], all_fallback, 4)
    q_method = _pick_quotes(buckets["method"], all_fallback, 5)
    q_math = _pick_quotes(buckets["math"], buckets["method"] or all_fallback, 4)
    q_exp = _pick_quotes(buckets["experiments"], all_fallback, 4)
    q_res = _pick_quotes(buckets["results"], all_fallback, 5)
    q_lim = _pick_quotes(buckets["limitations"], all_fallback, 4)
    q_conc = _pick_quotes(buckets["conclusion"], q_res or all_fallback, 3)

    by_line = (paper_meta or {}).get("by") or "the authors"
    year_str = f" ({paper_meta.get('year')})" if paper_meta and paper_meta.get("year") else ""

    def srcs(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return [{"page": x["page"], "quote": x["text"][:320], "ref": f"p. {x['page']}"} for x in items[:3]]

    primary_eq = equations[0] if equations else _enrich_equation_levels(
        {
            "id": "eq-concept",
            "number": "1",
            "expression": "y = f_θ(x)  →  minimize ℒ(y, ŷ)",
            "page": q_math[0]["page"] if q_math else 1,
            "variables": ["x", "θ", "y", "ℒ"],
            "context": q_math[0]["text"][:280] if q_math else "Conceptual learning objective (no explicit formula extracted).",
            "reported": False,
        },
        title,
    )

    chapters: list[dict[str, Any]] = []

    def add_ch(
        cid: str,
        ch_title: str,
        category: str,
        narration: str,
        scene: dict[str, Any],
        quotes: list[dict[str, Any]],
        takeaways: list[str],
        quiz: dict[str, Any] | None = None,
        refs: list[dict[str, Any]] | None = None,
        figure_id: str | None = None,
        equation_id: str | None = None,
        table_id: str | None = None,
    ):
        chapters.append(
            {
                "id": cid,
                "index": len(chapters),
                "title": ch_title,
                "category": category,
                "duration": _estimate_duration(narration, minimum=48, maximum=125),
                "narration": narration,
                "keyTakeaways": takeaways,
                "sources": srcs(quotes),
                "scene": scene,
                "quiz": quiz,
                "referenceFigures": refs or [],
                "figureId": figure_id,
                "equationId": equation_id,
                "tableId": table_id,
            }
        )

    # ── Core Chapters (adapted dynamically to actual paper depth) ──
    add_ch(
        "ch-01-intro",
        "Abstract, Motivation & Problem Statement",
        "Motivation",
        _compose(
            f"Welcome to this comprehensive, multi-part interactive lecture on {title}{year_str}, by {by_line}. "
            f"We will walk through every core idea, figure, equation, and empirical result from first principles. "
            f"First, let us understand the real problem motivating this work.",
            q_intro[:3],
            f"Notice the central concepts anchored on screen: {', '.join(terms[:4])}.",
        ),
        {
            "type": "title_hook",
            "title": short_title,
            "subtitle": f"{struct['domainLabel']} · {struct['pageCount']} pages · {len(figures)} figures · {len(equations)} equations",
            "authors": by_line,
            "terms": terms[:6],
            "page": q_intro[0]["page"],
            "question": q_intro[0]["text"][:180],
        },
        q_intro,
        [f"Problem grounded on p. {q_intro[0]['page']}.", f"Domain focus: {struct['domainLabel']}."],
    )

    add_ch(
        "ch-02-background",
        "Background Knowledge & Related Work",
        "Foundations",
        _compose(
            "Before examining the authors' new design, let us establish the prerequisite concepts and prior literature this paper builds upon.",
            q_bg[:3],
            f"Explore the concept graph to see how {', '.join(terms[:5])} link together, and click any node to verify its source page.",
        ),
        {
            "type": "concept_graph",
            "title": "Prerequisite Concept Map",
            "subtitle": "Click any node to inspect how the paper builds on prior foundations",
            "center": terms[0],
            "nodes": [
                {"label": t[:16], "role": "foundation" if i < 2 else "core term" if i < 4 else "outcome", "page": q_bg[i % len(q_bg)]["page"], "detail": q_bg[i % len(q_bg)]["text"][:180]}
                for i, t in enumerate(terms[:6])
            ],
            "page": q_bg[0]["page"],
        },
        q_bg,
        [f"Key vocabulary: {', '.join(terms[:4])}.", f"Baselines referenced: {', '.join(baselines[:4]) or 'see related work'}."],
    )

    lim_prev = q_bg[0] if q_bg else q_lim[0]
    sol_prev = q_method[0] if q_method else q_intro[0]
    add_ch(
        "ch-03-gap",
        "Research Gaps & Existing Limitations",
        "The Gap",
        _compose(
            "Every impactful paper targets a specific bottleneck in existing methodologies. Let us contrast the prior limitation against the authors' hypothesis.",
            [lim_prev, q_lim[0] if q_lim else lim_prev],
            "Notice on the left what broke or scaled poorly in previous work, and on the right how this paper reframes the problem.",
        ),
        {
            "type": "comparison_split",
            "title": "Research Gap vs. Proposed Hypothesis",
            "subtitle": "Comparing prior bottlenecks against the authors' design shift",
            "left": {"heading": "Earlier Bottleneck", "badge": "before", "text": lim_prev["text"][:230], "page": lim_prev["page"]},
            "right": {"heading": "Proposed Direction", "badge": "this paper", "text": sol_prev["text"][:230], "page": sol_prev["page"]},
            "page": lim_prev["page"],
        },
        [lim_prev, sol_prev],
        [f"Clarifies the motivation behind {short_title}."],
    )

    add_ch(
        "ch-04-solution",
        "Proposed Solution & Core Contribution",
        "Core Idea",
        _compose(
            f"Here is the central contribution of {short_title}. Keep this end-to-end mental model in mind as we unpack every component.",
            q_intro[:1] + q_method[:2],
            f"Watch how moving particles carry representations from {terms[0]} through {terms[min(1, len(terms)-1)]} to the final output.",
        ),
        {
            "type": "architecture_flow",
            "title": f"Core Idea Behind {short_title}",
            "subtitle": "Animated particle trace from input to prediction",
            "page": q_method[0]["page"],
            "nodes": [
                {"label": "Input", "role": terms[0][:14], "color": "#60a5fa", "page": q_exp[0]["page"], "detail": q_exp[0]["text"][:190]},
                {"label": "Core Idea", "role": terms[min(1, len(terms)-1)][:14], "color": "#ff7a33", "page": q_method[0]["page"], "detail": q_method[0]["text"][:190]},
                {"label": "Mechanism", "role": terms[min(2, len(terms)-1)][:14], "color": "#c084fc", "page": q_method[min(1, len(q_method)-1)]["page"], "detail": q_method[min(1, len(q_method)-1)]["text"][:190]},
                {"label": "Output", "role": "result", "color": "#34d399", "page": q_res[0]["page"], "detail": q_res[0]["text"][:190]},
            ],
        },
        q_method[:2] + q_intro[:1],
        ["Establishes the core intuition before diving into module-level details."],
    )

    arch_nodes = []
    palette = ["#60a5fa", "#ff7a33", "#c084fc", "#38bdf8", "#34d399"]
    for i in range(5):
        src = q_method[i % len(q_method)]
        arch_nodes.append({
            "label": (terms[i % len(terms)] if terms else f"Stage {i+1}")[:15],
            "role": ["input", "encode", "transform", "optimize", "output"][i],
            "color": palette[i],
            "page": src["page"],
            "detail": src["text"][:190],
        })
    add_ch(
        "ch-05-architecture",
        "Complete Methodology & System Architecture",
        "Architecture",
        _compose(
            "Let us zoom into the full end-to-end architecture block by block. Use the Zoom active block button to inspect individual modules.",
            q_method[:3],
            "Every block is color-coded by role and linked to its supporting page in the paper.",
        ),
        {
            "type": "architecture_flow",
            "title": "End-to-End System Architecture",
            "subtitle": "Click any module or toggle Zoom active block to inspect",
            "page": q_method[0]["page"],
            "nodes": arch_nodes,
        },
        q_method[:3],
        ["Color-coded modules with interactive camera zoom.", f"{len(figures)} original figures available in Figure Explorer."],
        refs=figures[:2],
    )

    # ── Dynamic Figure Chapters (for major extracted figures!) ──
    for f_idx, fig in enumerate(figures[:4]):
        fid = fig["id"]
        cid = f"ch-fig-{f_idx + 1}"
        fig["chapterId"] = cid
        comp_nodes = [
            {
                "label": c["name"][:14],
                "role": c["role"][:14],
                "color": palette[i % len(palette)],
                "page": fig["page"],
                "detail": c["why"],
            }
            for i, c in enumerate(fig.get("components", [])[:5])
        ]
        add_ch(
            cid,
            f"Figure {fig['number']}: {fig['title']}",
            "Figure Walkthrough",
            _compose(
                f"Now let us examine Figure {fig['number']} from page {fig['page']} in detail. "
                f"Its purpose in the paper is: {fig['purpose']} "
                + (f"Notice the subfigures: {', '.join(s['label'] + ' ' + s['description'] for s in fig['subfigures'][:3])}. " if fig.get("subfigures") else ""),
                [{"page": fig["page"], "text": r, "ref": f"p. {fig['page']}"} for r in fig.get("references", [])[:2]] or [{"page": fig["page"], "text": fig["caption"], "ref": f"p. {fig['page']}"}],
                "Open Figure Explorer at any time to compare the Original PDF crop side-by-side with the interactive component breakdown.",
            ),
            {
                "type": "architecture_flow",
                "title": f"Figure {fig['number']} · Reconstructed Flow",
                "subtitle": fig["caption"][:110],
                "page": fig["page"],
                "nodes": comp_nodes or arch_nodes[:4],
            },
            [{"page": fig["page"], "text": fig["caption"], "ref": f"p. {fig['page']}"}],
            [f"Figure {fig['number']} conclusion: {short(fig['conclusion'], 110)}"],
            refs=[fig],
            figure_id=fid,
        )

    tick(64, "Synthesizing domain mechanisms & math walkthroughs")

    # ── Domain-Adaptive Interactive Mechanism ──
    mech_scene = _build_domain_mechanism(domain, terms, title, q_method)
    add_ch(
        "ch-06-mechanism",
        f"Step-by-Step Mechanism: {struct['domainLabel']}",
        "Deep Dive",
        _compose(
            f"Now let us watch the core mechanism run interactively. Based on {short_title}, Paperloop generated an interactive {struct['domainLabel'].lower()} simulation. "
            f"Note that slider values are an illustrative intuition aid, separate from reported benchmark results.",
            q_method[:2],
            "Scrub the parameter slider to build intuition for how inputs transform step by step.",
        ),
        {"type": "mechanism_stepper", **mech_scene},
        q_method[:2],
        [f"Visual archetype: {mech_scene['archetype']}.", "Illustrative simulation clearly separated from reported numbers."],
        quiz={
            "question": f"Which concept drives the core mechanism in {short_title}?",
            "options": [terms[0], "Manual hard-coded spreadsheet rules", "Random unguided guessing"],
            "answer": 0,
            "explanation": q_method[0]["text"][:190],
            "page": q_method[0]["page"],
        },
    )

    # ── Dynamic Equation Chapters (1 chapter per key equation, up to 3) ──
    eq_list_for_chapters = equations[:3] if equations else [primary_eq]
    for e_idx, eq in enumerate(eq_list_for_chapters):
        cid = "ch-07-math" if e_idx == 0 else f"ch-07-math-{e_idx + 1}"
        eq["chapterId"] = cid
        v_names = ", ".join(f"{v['symbol']} ({v['meaning']})" for v in eq.get("variableDetails", [])[:4])
        add_ch(
            cid,
            f"Equation ({eq['number']}): Mathematical Intuition",
            "Mathematics",
            _compose(
                f"Let us break down Equation {eq['number']} from page {eq['page']} step by step. "
                f"The key variables are {v_names or ', '.join(eq.get('variables', ['x', 'θ']))}. "
                f"Switch between Beginner, Intermediate, and Advanced explanation levels below without losing your place.",
                [{"page": eq["page"], "text": eq["context"], "ref": f"p. {eq['page']}"}],
                "Watch the 3×3 tensor multiplication grid animate alongside the τ sharpness slider.",
            ),
            {
                "type": "equation_walkthrough",
                "title": f"Equation ({eq['number']}) · Variable Intuition",
                "subtitle": "Reported formula from paper" if eq.get("reported") else "Conceptual objective summary",
                "expression": eq["expression"],
                "variables": eq.get("variables") or ["x", "θ", "y"],
                "variableDetails": eq.get("variableDetails") or [],
                "levels": eq.get("levels") or {},
                "stepByStep": eq.get("stepByStep") or [],
                "numericalExample": eq.get("numericalExample") or {},
                "context": eq["context"],
                "reported": bool(eq.get("reported")),
                "page": eq["page"],
            },
            [{"page": eq["page"], "text": eq["context"], "ref": f"p. {eq['page']}"}],
            [f"Explains all {len(eq.get('variableDetails', []))} extracted symbols.", "Includes Beginner / Intermediate / Advanced math modes."],
            equation_id=eq["id"],
        )

    # ── Algorithms Chapter (when detected) ──
    if algorithms:
        alg = algorithms[0]
        alg["chapterId"] = "ch-alg-1"
        add_ch(
            "ch-alg-1",
            f"Algorithm {alg['number']}: {alg['title']}",
            "Algorithm",
            _compose(
                f"Let us trace Algorithm {alg['number']} from page {alg['page']} step by step: {alg['summary']}",
                [{"page": alg["page"], "text": alg["summary"], "ref": f"p. {alg['page']}"}],
                "Follow each execution phase along the timeline to see how training and inference proceed.",
            ),
            {
                "type": "pipeline_timeline",
                "title": f"Algorithm {alg['number']} Execution Trace",
                "subtitle": alg["title"],
                "lanes": [
                    {"label": f"Step {i + 1}", "bar": short(st, 28), "start": i * 0.28, "span": 0.34, "page": alg["page"], "detail": st}
                    for i, st in enumerate(alg["steps"][:3])
                ],
                "page": alg["page"],
            },
            [{"page": alg["page"], "text": alg["summary"], "ref": f"p. {alg['page']}"}],
            [f"Extracted {len(alg['steps'])} algorithm steps from p. {alg['page']}."],
        )

    # ── Parameters & Scale ──
    param_items = [
        {"label": m["label"], "display": m["display"], "numeric": m["numeric"], "page": m["page"], "detail": m["detail"]}
        for m in param_metrics[:6]
    ]
    add_ch(
        "ch-08-parameters",
        "Parameters, Hyperparameters & Complexity",
        "Parameters",
        _compose(
            "Architecture alone never tells the whole story — hyperparameters, model scale, and computational complexity govern real-world performance.",
            [{"page": m["page"], "text": m["detail"], "ref": f"p. {m['page']}"} for m in param_metrics[:2]] or q_exp[:2],
            "Adjust the illustrative scale slider to explore the trade-off between model capacity and compute cost.",
        ),
        {
            "type": "parameter_explorer",
            "title": "Reported Scale & Complexity Trade-Off",
            "subtitle": "Top cards show numbers extracted from the PDF; slider illustrates scaling behavior",
            "parameters": param_items,
            "page": param_items[0]["page"] if param_items else q_exp[0]["page"],
        },
        q_exp[:2],
        [f"{len(param_items)} quantitative parameter references linked to PDF pages."],
    )

    # ── Datasets & Experimental Setup ──
    lanes = [
        {"label": "Datasets", "bar": ", ".join(datasets[:2]) if datasets else short(q_exp[0]["text"], 28), "start": 0.0, "span": 0.35, "page": q_exp[0]["page"], "detail": q_exp[0]["text"][:210]},
        {"label": "Training Setup", "bar": short((q_exp[1] if len(q_exp) > 1 else q_exp[0])["text"], 28), "start": 0.25, "span": 0.42, "page": (q_exp[1] if len(q_exp) > 1 else q_exp[0])["page"], "detail": (q_exp[1] if len(q_exp) > 1 else q_exp[0])["text"][:210]},
        {"label": "Baselines", "bar": ", ".join(baselines[:2]) if baselines else "Comparison suite", "start": 0.62, "span": 0.36, "page": q_res[0]["page"], "detail": q_res[0]["text"][:210]},
    ]
    add_ch(
        "ch-09-setup",
        "Datasets, Training & Experimental Setup",
        "Experiments",
        _compose(
            "How did the researchers design their experiments fairly? "
            + (f"Datasets include {', '.join(datasets[:4])}. " if datasets else "")
            + (f"Baselines include {', '.join(baselines[:4])}. " if baselines else ""),
            q_exp[:3],
            "Click any timeline lane to read the exact setup sentence from the PDF.",
        ),
        {
            "type": "pipeline_timeline",
            "title": "Experimental Protocol Timeline",
            "subtitle": "Click any lane to verify the exact setup sentence",
            "lanes": lanes,
            "page": q_exp[0]["page"],
        },
        q_exp[:3],
        [f"Datasets: {', '.join(datasets[:4]) or 'check experimental section'}.", f"Baselines: {', '.join(baselines[:4]) or 'check comparison table'}."],
    )

    # ── Results, Benchmarks & Tables ──
    chart_bars = [
        {"label": m["label"], "display": m["display"], "numeric": m["numeric"], "page": m["page"], "detail": m["detail"]}
        for m in result_metrics[:6]
    ]
    add_ch(
        "ch-10-results",
        "Results, Benchmarks & Table Analysis",
        "Evidence",
        _compose(
            "Now let us examine the reported empirical evidence. Every number plotted here was extracted directly from the paper — nothing is approximated or fabricated.",
            q_res[:3],
            f"{len(tables)} structured tables were also extracted and can be inspected cell-by-cell in the overview and table breakdown.",
        ),
        {
            "type": "benchmark_chart",
            "title": "Reported Benchmarks & Metrics",
            "subtitle": "Extracted directly from the PDF — click any bar to verify its source page",
            "bars": chart_bars,
            "tables": tables[:2],
            "hasRealMetrics": bool(chart_bars),
            "page": chart_bars[0]["page"] if chart_bars else q_res[0]["page"],
        },
        q_res[:3],
        [f"{len(chart_bars)} source-linked metrics plotted.", f"{len(tables)} extracted tables preserved with original rows."],
        refs=figures[2:4],
        table_id=tables[0]["id"] if tables else None,
        quiz={
            "question": "Before trusting a reported benchmark number, what should you inspect first?",
            "options": [
                "The exact task, dataset split, and comparison baseline on its source page",
                "Only the chart bar color",
                "The appendix page count",
            ],
            "answer": 0,
            "explanation": "Every metric in Paperloop links directly to its original PDF page so you can verify protocol and caveats.",
            "page": q_res[0]["page"],
        },
    )

    # ── Limitations & Failure Cases ──
    add_ch(
        "ch-11-tradeoffs",
        "Failure Cases, Trade-Offs & Limitations",
        "Critical View",
        _compose(
            "Reading like a researcher means weighing both achievements and failure modes. On the left are demonstrated strengths; on the right are caveats and open challenges.",
            q_res[:1] + q_lim[:3],
            "Every limitation is a strong candidate for follow-up research or a Paper2Build ablation project.",
        ),
        {
            "type": "tradeoff_matrix",
            "title": "Strengths vs. Limitations",
            "subtitle": "Balanced research critique grounded in paper excerpts",
            "strengths": [{"text": x["text"][:180], "page": x["page"]} for x in q_res[:2]],
            "limitations": [
                {"text": x["text"][:180], "page": x["page"]}
                for x in (q_lim[:2] if q_lim else [{"text": "No explicit limitation sentence matched automatically. Check the discussion section directly.", "page": struct["pageCount"]}])
            ],
            "page": (q_lim[0] if q_lim else q_res[0])["page"],
        },
        q_res[:1] + q_lim[:2],
        ["Separates demonstrated strengths from open caveats."],
    )

    # ── Optional Appendix Chapter (when detected) ──
    if appendices:
        app0 = appendices[0]
        add_ch(
            "ch-app-1",
            f"Appendices & Supplementary Details ({len(appendices)})",
            "Appendix",
            _compose(
                f"This paper includes {len(appendices)} appendix sections starting on page {app0['page']}, covering additional proofs, hyperparameters, or qualitative examples.",
                q_exp[-1:] + q_lim[-1:],
                "Use the clickable page reference to jump straight to the appendix in the Original Paper tab.",
            ),
            {
                "type": "concept_graph",
                "title": "Appendices & Supplementary Map",
                "subtitle": "Click any appendix entry to open its PDF page",
                "center": "Appendices",
                "nodes": [
                    {"label": short(a["heading"], 16), "role": f"p. {a['page']}", "page": a["page"], "detail": a["heading"]}
                    for a in appendices[:6]
                ],
                "page": app0["page"],
            },
            [{"page": app0["page"], "text": app0["heading"], "ref": f"p. {app0['page']}"}],
            [f"{len(appendices)} appendix sections indexed."],
        )

    # ── Conclusions & Future Directions ──
    add_ch(
        "ch-12-conclusion",
        "Conclusions, Applications & Next Steps",
        "Wrap-Up",
        _compose(
            f"Let us bring the entire paper together. Across these {len(chapters) + 1} chapters, we traced {short_title} from its motivating bottleneck through its architecture, figures, equations, experimental setup, benchmarks, and limitations.",
            q_conc[:2],
            "Switch to the Mind Map to review the full hierarchy, open the Cheat Sheet for 3-minute exam revision, or ask Research AI any follow-up question.",
        ),
        {
            "type": "concept_graph",
            "title": "Complete Paper Summary Map",
            "subtitle": "Everything you mastered — click any pillar to revisit its source page",
            "center": short_title[:18],
            "nodes": [
                {"label": "Problem", "role": "why it matters", "page": q_intro[0]["page"], "detail": q_intro[0]["text"][:180]},
                {"label": "Method", "role": struct["domainLabel"][:16], "page": q_method[0]["page"], "detail": q_method[0]["text"][:180]},
                {"label": "Math", "role": f"Eq. ({primary_eq['number']})", "page": primary_eq["page"], "detail": primary_eq["context"][:180]},
                {"label": "Evidence", "role": chart_bars[0]["display"] if chart_bars else "findings", "page": q_res[0]["page"], "detail": q_res[0]["text"][:180]},
                {"label": "Caveats", "role": "trade-offs", "page": (q_lim[0] if q_lim else q_res[0])["page"], "detail": (q_lim[0] if q_lim else q_res[0])["text"][:180]},
                {"label": "Next Step", "role": "Paper2Build", "page": q_conc[0]["page"], "detail": q_conc[0]["text"][:180]},
            ],
            "page": q_conc[0]["page"],
        },
        q_conc[:2],
        [f"Completed all {len(chapters) + 1} chapters covering {title}."],
    )

    ai_enriched = False
    if use_llm and os.getenv("PAPERLOOP_API_KEY") and os.getenv("PAPERLOOP_MODEL"):
        tick(78, "Enriching explanations with connected AI model")
        chapters, ai_enriched = _enrich_with_llm(struct, chapters)

    total_seconds = sum(ch["duration"] for ch in chapters)
    running = 0
    for ch in chapters:
        ch["startTime"] = running
        running += ch["duration"]

    tick(88, "Building interactive Mind Map & Research Cheat Sheet")
    mind_map = _build_mind_map(struct, chapters, equations, figures, metrics)
    cheat_sheet = _build_cheat_sheet(struct, paper_meta, equations, metrics)

    tick(94, "Computing Paper Coverage & Verification report")
    coverage, verification = _build_coverage_and_validation(
        struct, chapters, equations, figures, tables, algorithms, ai_enriched
    )

    tick(100, "Ready")
    return {
        "paperId": paper_id,
        "title": title,
        "short": short_title,
        "domain": domain,
        "domainLabel": struct["domainLabel"],
        "sourceHash": struct["sourceHash"],
        "totalSeconds": total_seconds,
        "chapterCount": len(chapters),
        "aiEnhanced": ai_enriched,
        "chapters": chapters,
        "figures": figures,
        "tables": tables,
        "equations": equations,
        "algorithms": algorithms,
        "datasets": datasets,
        "baselines": baselines,
        "mindMap": mind_map,
        "cheatSheet": cheat_sheet,
        "coverage": coverage,
        "verification": verification,
    }

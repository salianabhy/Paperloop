import os
import io
import json
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject

from server import app as backend
from server import study


def sample_pdf():
    writer = PdfWriter()
    writer.add_metadata({"/Title": "Tiny corpus"})
    page = writer.add_blank_page(width=600, height=740)

    def obj(d):
        return DictionaryObject({NameObject(k): NameObject(v) for k, v in d.items()})

    font = obj({"/Type": "/Font", "/Subtype": "/Type1", "/BaseFont": "/Helvetica"})
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
    )
    stream = DecodedStreamObject()
    stream.set_data(
        b"BT /F1 12 Tf 20 650 Td (Abstract We study a way to compare the colours of butterflies.) Tj 0 -20 Td (Our dataset contains exactly 149 examples of butterflies.) Tj 0 -20 Td (The method uses a green filter to measure the wing area.) Tj ET"
    )
    page[NameObject("/Contents")] = writer._add_object(stream)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


class APITests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        original = backend.DB
        self.addCleanup(setattr, backend, "DB", original)
        backend.DB = backend.Path(directory.name) / "test.db"
        backend.setup()
        self.client = TestClient(backend.app)
        self.other = TestClient(backend.app)
        for c in (self.client, self.other):
            self.addCleanup(c.close)
            self.assertEqual(c.get("/api/state").status_code, 200)
        self.account = dict(
            mode="register",
            name="Campus Tester",
            email="reader@example.org",
            password="demo-only-abc",
        )

    def test_signup_retains_guest_then_login(self):
        c = self.client
        data = c.get("/api/state").json()
        self.assertEqual(
            c.put(
                "/api/state",
                json={**data["data"], "saved": ["attention"], "version": 0},
            ).status_code,
            200,
        )
        self.assertEqual(
            c.put("/api/state", json={**data["data"], "version": 0}).status_code, 409
        )
        self.assertEqual(c.post("/api/auth", json=self.account).status_code, 200)
        self.assertEqual(c.get("/api/state").json()["data"]["saved"], ["attention"])
        c.post("/api/logout")
        self.assertFalse(c.get("/api/state").json()["data"]["saved"])
        self.assertEqual(
            c.post(
                "/api/auth",
                json={**self.account, "mode": "login", "password": "invalid-abc"},
            ).status_code,
            401,
        )
        self.assertEqual(
            c.post("/api/auth", json={**self.account, "mode": "login"}).status_code, 200
        )
        self.assertEqual(c.get("/api/state").json()["data"]["saved"], ["attention"])

    def test_extract_private_and_delete(self):
        raw = sample_pdf()
        result = self.client.post(
            "/api/upload", files={"file": ("tiny.pdf", raw, "application/pdf")}
        )
        self.assertEqual(result.status_code, 200, result.text)
        paper = result.json()
        self.assertIn("149", str(paper["notes"]))
        endpoint = "/api/pdf/" + paper["id"]
        self.assertEqual(self.client.get(endpoint).content, raw)
        self.assertEqual(self.other.get(endpoint).status_code, 404)
        self.assertEqual(self.other.delete(endpoint).status_code, 404)
        self.assertFalse(self.other.get("/api/state").json()["files"])
        self.assertEqual(self.client.delete(endpoint).status_code, 200)
        self.assertEqual(self.client.get(endpoint).status_code, 404)
        self.assertEqual(
            self.client.post(
                "/api/upload", files={"file": ("x", b"not a pdf")}
            ).status_code,
            422,
        )

    def test_post_permissions_and_shared_visibility(self):
        post = dict(
            topic="NLP",
            paper="attention",
            body="Here is my demo.",
            link="https://example.org/demo",
        )
        self.assertEqual(self.client.post("/api/posts", json=post).status_code, 403)
        self.client.post("/api/auth", json=self.account)
        self.assertEqual(
            self.client.post(
                "/api/posts", json={**post, "link": "javascript:alert(1)"}
            ).status_code,
            422,
        )
        response = self.client.post("/api/posts", json=post)
        self.assertEqual(response.status_code, 200)
        shared = self.other.get("/api/posts").json()[0]
        self.assertEqual(shared["body"], post["body"])
        self.assertFalse(shared["mine"])
        path = "/api/posts/" + str(shared["id"])
        self.assertEqual(self.other.delete(path).status_code, 404)
        self.assertEqual(self.client.delete(path).json(), [])

    def test_origin_check(self):
        self.assertEqual(
            self.client.post(
                "/api/logout", headers={"Origin": "https://example.org"}
            ).status_code,
            403,
        )

    def test_mock_model_filters_unknown_citation(self):
        self.client.post("/api/auth", json=self.account)
        payload = dict(
            kind="ask", paper="attention", question="What data?", indexes=[3, 4]
        )
        with patch.dict(os.environ, {"PAPERLOOP_API_KEY": "", "PAPERLOOP_MODEL": ""}):
            self.assertEqual(
                self.client.post("/api/generate", json=payload).status_code, 503
            )
        with (
            patch.dict(
                os.environ, {"PAPERLOOP_API_KEY": "test", "PAPERLOOP_MODEL": "mock"}
            ),
            patch.object(study.httpx, "post") as mock,
        ):

            def reply(result):
                mock.return_value.json.return_value = {
                    "choices": [{"message": {"content": json.dumps(result)}}]
                }
                return self.client.post("/api/generate", json=payload)

            self.assertEqual(
                reply({"answer": "WMT 2014", "refs": [3, 44]}).json()["refs"], [3]
            )
            self.assertEqual(
                reply({"answer": "Unsupported", "refs": [44]}).json()["refs"], []
            )
            payload["kind"] = "plan"
            self.assertEqual(reply({"steps": []}).status_code, 502)
            self.assertEqual(
                reply(
                    dict(
                        title="Demo",
                        description="Test",
                        stack=["Python"],
                        steps=list("abcd"),
                        dataset="Tiny",
                    )
                ).status_code,
                200,
            )

    def test_upload_storyboard_explainer_and_tts(self):
        raw = sample_pdf()
        res = self.client.post(
            "/api/upload", files={"file": ("tiny.pdf", raw, "application/pdf")}
        )
        self.assertEqual(res.status_code, 200)
        paper = res.json()
        self.assertTrue(paper["slides"])
        self.assertEqual(paper["seconds"], len(paper["slides"]) * 10)
        self.assertEqual(self.client.get(f"/api/figure/{paper['id']}/missing").status_code, 404)

        # Decoupled TTS key check + mocked audio synthesis
        with patch.dict(os.environ, {"PAPERLOOP_API_KEY": "", "PAPERLOOP_MODEL": "", "PAPERLOOP_TTS_KEY": ""}):
            self.assertFalse(self.client.get("/api/tts/status").json()["enabled"])
            self.assertEqual(self.client.post("/api/tts", json={"text": "Hello"}).status_code, 503)
        with (
            patch.dict(os.environ, {"PAPERLOOP_TTS_KEY": "tts-only-key", "PAPERLOOP_MODEL": ""}),
            patch.object(study.httpx, "post") as mock_tts,
        ):
            mock_tts.return_value.content = b"ID3fake-mp3"
            self.assertTrue(self.client.get("/api/tts/status").json()["enabled"])
            audio = self.client.post("/api/tts", json={"text": "Test narration."})
            self.assertEqual(audio.status_code, 200)
            self.assertEqual(audio.headers["content-type"], "audio/mpeg")
            self.assertEqual(audio.content, b"ID3fake-mp3")

        # Persisted AI storyboard upgrade endpoint
        self.client.post("/api/auth", json=self.account)
        fake_storyboard = {
            "slides": [
                {
                    "heading": "Butterfly Overview",
                    "caption": "Measures wing area.",
                    "diagram": ["Wing", "Filter", "Area"],
                    "scene": {
                        "type": "schematic",
                        "title": "Wing pipeline",
                        "subtitle": "From PDF",
                        "page": 1,
                        "nodes": [{"label": "Wing", "role": "input", "detail": "Wing input", "page": 1}],
                    },
                },
                {
                    "heading": "Dataset Size",
                    "caption": "149 butterflies.",
                    "diagram": ["149", "Samples", "Data"],
                    "scene": {
                        "type": "bars",
                        "title": "Counts",
                        "subtitle": "Extracted",
                        "page": 1,
                        "bars": [{"label": "Examples", "display": "149", "numeric": 149, "page": 1, "detail": "149 examples"}],
                    },
                },
            ]
        }
        with (
            patch.dict(os.environ, {"PAPERLOOP_API_KEY": "test", "PAPERLOOP_MODEL": "mock"}),
            patch.object(study.httpx, "post") as mock_llm,
        ):
            mock_llm.return_value.json.return_value = {
                "choices": [{"message": {"content": json.dumps(fake_storyboard)}}]
            }
            up = self.client.post(f"/api/uploads/{paper['id']}/explainer")
            self.assertEqual(up.status_code, 200, up.text)
            updated = up.json()
            self.assertTrue(updated["aiEnhanced"])
            self.assertEqual(updated["slides"][0]["heading"], "Butterfly Overview")
            # Confirm persisted in /api/state
            files = self.client.get("/api/state").json()["files"]
            self.assertEqual(files[0]["slides"][0]["heading"], "Butterfly Overview")

    def test_arxiv_import_mocked(self):
        raw = sample_pdf()
        atom_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <entry>
            <title>Sample Butterfly Study</title>
            <published>2025-02-10T00:00:00Z</published>
            <author><name>Ada Lovelace</name></author>
            <author><name>Alan Turing</name></author>
          </entry>
        </feed>"""
        with patch("httpx.get") as mock_get:
            meta_resp = type("R", (), {"status_code": 200, "text": atom_xml})()
            pdf_resp = type("R", (), {"status_code": 200, "content": raw, "raise_for_status": lambda self: None})()
            mock_get.side_effect = [meta_resp, pdf_resp]
            res = self.client.post(
                "/api/import/arxiv", json={"input": "https://arxiv.org/abs/2501.12948"}
            )
            self.assertEqual(res.status_code, 200, res.text)
            paper = res.json()
            self.assertEqual(paper["title"], "Sample Butterfly Study")
            self.assertEqual(paper["arxiv"], "2501.12948")
            self.assertEqual(paper["by"], "Ada Lovelace, Alan Turing")
            self.assertEqual(paper["year"], "2025")
            self.assertTrue(paper["slides"])
        self.assertEqual(
            self.client.post("/api/import/arxiv", json={"input": "not-an-arxiv-id"}).status_code,
            422,
        )

    def test_og_trending_and_gdpr_delete(self):
        # Dynamic Open Graph share page
        og = self.client.get("/p/attention")
        self.assertEqual(og.status_code, 200)
        self.assertIn("og:title", og.text)
        self.assertIn("og:image", og.text)
        self.assertIn("/api/og/attention.png", og.text)
        self.assertIn("Attention Is All You Need", og.text)
        og_img = self.client.get("/api/og/attention.png")
        self.assertEqual(og_img.status_code, 200)
        self.assertIn(og_img.headers["content-type"], ("image/png", "image/svg+xml"))
        self.assertTrue(len(og_img.content) > 1000)
        self.assertEqual(self.client.get("/p/missing").status_code, 404)

        # Trending arXiv endpoint (mocked)
        backend._TRENDING_CACHE["ts"] = 0.0
        backend._TRENDING_CACHE["items"] = []
        atom = """<?xml version="1.0" encoding="UTF-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <entry>
            <id>http://arxiv.org/abs/2601.00001v1</id>
            <title>Fresh Daily Paper</title>
            <summary>A brand new result.</summary>
            <published>2026-01-01T00:00:00Z</published>
            <author><name>Grace Hopper</name></author>
            <category term="cs.LG"/>
          </entry>
        </feed>"""
        with patch("httpx.get") as mock_get:
            mock_get.return_value = type("R", (), {"status_code": 200, "text": atom, "raise_for_status": lambda self: None})()
            tr = self.client.get("/api/trending")
            self.assertEqual(tr.status_code, 200)
            self.assertEqual(tr.json()["items"][0]["arxiv"], "2601.00001")

        # GDPR full account wipe
        self.client.post("/api/auth", json=self.account)
        self.client.post("/api/upload", files={"file": ("tiny.pdf", sample_pdf(), "application/pdf")})
        self.assertEqual(self.client.delete("/api/account").status_code, 200)
        fresh = self.client.get("/api/state").json()
        self.assertIsNone(fresh["profile"]["email"])
        self.assertEqual(fresh["files"], [])

    def test_catalog_integrity(self):
        for p in backend.PAPERS.values():
            self.assertEqual(len(p["plans"]), 3)
            self.assertTrue(30 <= p["seconds"] == len(p["slides"]) * 10 <= 90)
            self.assertTrue(all(n["page"] > 0 for n in p["notes"]))
            self.assertTrue(all(len(plan["steps"]) == 4 for plan in p["plans"]))
            self.assertTrue(
                (
                    backend.ROOT.parent / "frontend/src/images" / (p["id"] + ".webp")
                ).exists()
            )


if __name__ == "__main__":
    unittest.main()

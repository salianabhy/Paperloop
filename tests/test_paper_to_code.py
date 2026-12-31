import json
import os
import tempfile
import unittest

from fastapi.testclient import TestClient


class PaperToCodeUnitTests(unittest.TestCase):
    def test_sandbox_executes_numpy_and_blocks_unsafe_code(self):
        from server.paper_to_code import run_sandboxed_python

        ok_res = run_sandboxed_python(
            "import numpy as np\nx = np.ones((2, 4)) * PARAMS.get('scale', 2)\n"
            "emit_result({'shapes': [{'name': 'x', 'shape': list(x.shape)}], 'sum': float(x.sum())})",
            {"scale": 3},
        )
        self.assertTrue(ok_res["ok"])
        self.assertEqual(ok_res["status"], "tested")
        self.assertEqual(ok_res["result"]["shapes"][0]["shape"], [2, 4])
        self.assertEqual(ok_res["result"]["sum"], 24.0)

        blocked = run_sandboxed_python("import os\nprint(os.getcwd())")
        self.assertFalse(blocked["ok"])
        self.assertEqual(blocked["status"], "blocked")

        syntax_err = run_sandboxed_python("def broken(:\n  pass")
        self.assertFalse(syntax_err["ok"])
        self.assertIn("SyntaxError", syntax_err["stderr"])

    def test_multidomain_equation_architecture_notebook_repro(self):
        from server.lecture_engine import build_deep_lecture
        from server.paper_parser import parse_paper_structure
        from server.paper_to_code import (
            build_algorithm_notebook,
            build_architecture_code,
            build_equation_code,
            build_reproduction_guide,
        )

        papers = [
            {
                "id": "unseen-diffusion",
                "title": "Latent Score Diffusion Models",
                "authors": "A. Author",
                "year": 2024,
                "venue": "ICML",
                "abstract": "Denoising diffusion probabilistic models with DDPM forward noise schedule x_t = sqrt(alpha_bar_t)x_0 + sqrt(1-alpha_bar_t)eps.",
                "summary": "Iterative Gaussian denoising with U-Net noise prediction.",
                "slides": [],
                "figs": [],
            },
            {
                "id": "unseen-rl",
                "title": "Advantage Actor-Critic with Clipped Ratios",
                "authors": "B. Author",
                "year": 2023,
                "venue": "NeurIPS",
                "abstract": "Reinforcement learning with clipped surrogate PPO objective and advantage estimation.",
                "summary": "Policy gradient optimization with clipped probability ratios.",
                "slides": [],
                "figs": [],
            },
        ]

        codes = []
        for p in papers:
            struct = parse_paper_structure(raw_pdf=None, title=p["title"], paper_dict=p)
            lec = build_deep_lecture(p, struct)
            for lvl in ("beginner", "intermediate", "advanced"):
                eq_out = build_equation_code(lec, None, lvl, use_llm=False)
                self.assertEqual(eq_out["level"], lvl)
                self.assertTrue(eq_out["sandboxResult"]["ok"])
                self.assertTrue(len(eq_out["lineMap"]) >= 2)
                self.assertIn("torch", eq_out["pytorchCode"])

            arch = build_architecture_code(lec, None, "intermediate")
            self.assertTrue(len(arch["components"]) >= 3)
            self.assertTrue(arch["sandboxResult"]["ok"])
            self.assertIn("nn.Module", arch["pytorchCode"])

            nb = build_algorithm_notebook(lec, None, "intermediate")
            self.assertEqual(nb["ipynb"]["nbformat"], 4)
            self.assertTrue(nb["sandboxResult"]["ok"])

            repro = build_reproduction_guide(lec, "advanced")
            self.assertEqual(repro["verificationStatus"], "unverified")
            self.assertTrue(len(repro["checklist"]) >= 4)
            codes.append(eq_out["pythonCode"])

        self.assertNotEqual(codes[0], codes[1])


class PaperToCodeApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.tmp.close()
        os.environ["PAPERLOOP_DB"] = self.tmp.name
        import server.app as srv

        srv.DB = self.tmp.name
        srv.setup()
        self.client = TestClient(srv.app)
        self.assertEqual(self.client.get("/api/state").status_code, 200)

    def tearDown(self):
        try:
            os.unlink(self.tmp.name)
        except OSError:
            pass

    def test_code_bundle_generate_cache_and_sandbox_endpoint(self):
        bundle = self.client.get("/api/code/attention/bundle?level=intermediate")
        self.assertEqual(bundle.status_code, 200)
        bjson = bundle.json()
        self.assertEqual(bjson["paperId"], "attention")
        self.assertTrue(len(bjson["equations"]) >= 1)
        self.assertTrue(len(bjson["components"]) >= 3)

        gen1 = self.client.post(
            "/api/code/attention/generate",
            json={"kind": "equation", "itemId": bjson["equations"][0]["id"], "level": "beginner"},
        )
        self.assertEqual(gen1.status_code, 200)
        self.assertFalse(gen1.json()["cached"])
        self.assertTrue(gen1.json()["sandboxResult"]["ok"])

        gen2 = self.client.post(
            "/api/code/attention/generate",
            json={"kind": "equation", "itemId": bjson["equations"][0]["id"], "level": "beginner"},
        )
        self.assertEqual(gen2.status_code, 200)
        self.assertTrue(gen2.json()["cached"])

        run_res = self.client.post(
            "/api/code/run",
            json={"code": gen1.json()["pythonCode"], "params": {"seq_len": 3, "d_k": 4, "temperature": 1.0}},
        )
        self.assertEqual(run_res.status_code, 200)
        self.assertTrue(run_res.json()["ok"])
        self.assertEqual(run_res.json()["result"]["shapes"][0]["shape"], [3, 4])

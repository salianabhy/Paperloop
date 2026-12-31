"""End-to-end tests for the generalized deep research paper lecture engine & API."""

import os
import tempfile
import time
import unittest

import pymupdf as fitz
from fastapi.testclient import TestClient

from server.lecture_engine import parse_paper_structure, build_deep_lecture


def _make_pdf(pages_text: list[str], title: str) -> bytes:
    doc = fitz.open()
    doc.set_metadata({"title": title})
    for text in pages_text:
        page = doc.new_page(width=612, height=792)
        page.insert_textbox(fitz.Rect(50, 50, 562, 742), text, fontsize=11)
    raw = doc.tobytes()
    doc.close()
    return raw


class LectureEngineTests(unittest.TestCase):
    def test_transformer_pdf_detects_domain_and_equation(self):
        raw = _make_pdf(
            [
                "Abstract\nWe propose a sparse multi-head self-attention Transformer architecture for long-context language modeling. Existing recurrent networks process tokens sequentially and bottleneck on long sequences.\n\n1. Introduction\nOur architecture encodes token embeddings with sinusoidal positional encodings and computes parallel attention scores across 12 layers and 8 heads.",
                "2. Method\nFor each query Q, key K, and value V, scaled dot-product attention is computed as:\nAttention(Q, K, V) = softmax(Q K^T / sqrt(d_k)) V (1)\nThis formulation reduces path length between distant tokens and stabilizes gradients during training on large corpora.",
                "3. Experiments and Results\nWe evaluate on WMT 2014 and WikiText benchmarks using an Adam optimizer for 100000 steps. Our model achieves 29.3 BLEU and 3.4x faster training latency compared to LSTM baselines. Limitations include quadratic memory scaling with sequence length.",
            ],
            "Sparse Long-Context Transformer",
        )
        struct = parse_paper_structure(raw_pdf=raw)
        self.assertEqual(struct["domain"], "transformer")
        self.assertGreaterEqual(len(struct["equations"]), 1)
        lec = build_deep_lecture("test-tx", struct, use_llm=False)
        self.assertEqual(lec["chapterCount"], 12)
        self.assertGreaterEqual(lec["totalSeconds"], 480)
        mech = next(c for c in lec["chapters"] if c["id"] == "ch-06-mechanism")
        self.assertEqual(mech["scene"]["archetype"], "attention")
        self.assertTrue(mech["scene"]["isIllustrative"])
        res_ch = next(c for c in lec["chapters"] if c["id"] == "ch-10-results")
        displays = " ".join(b["display"] for b in res_ch["scene"]["bars"])
        self.assertIn("29.3", displays)

    def test_cnn_vision_pdf_detects_convolution_archetype(self):
        raw = _make_pdf(
            [
                "Abstract\nWe present a lightweight convolutional neural network (CNN) with adaptive pooling and depthwise convolution kernels for real-time image classification on ImageNet and CIFAR-10.",
                "Method\nOur residual feature map blocks apply 3x3 convolution filters followed by spatial pooling layers to extract hierarchical visual features while cutting parameter count to 4.2M parameters.",
                "Results\nExperiments demonstrate 78.6% top-1 accuracy on ImageNet and 94.1% on CIFAR-10, outperforming ResNet baselines with 2.8x fewer FLOPs. However, robustness under extreme motion blur remains a limitation for future work.",
            ],
            "Adaptive Kernel CNN",
        )
        struct = parse_paper_structure(raw_pdf=raw)
        self.assertEqual(struct["domain"], "cnn_vision")
        lec = build_deep_lecture("test-cnn", struct, use_llm=False)
        mech = next(c for c in lec["chapters"] if c["id"] == "ch-06-mechanism")
        self.assertEqual(mech["scene"]["archetype"], "convolution")

    def test_robotics_pdf_detects_robotics_archetype(self):
        raw = _make_pdf(
            [
                "Abstract\nWe introduce an embodied robotics manipulation policy trained on 50000 real-world robot arm demonstrations with gripper control and visual observation feedback.",
                "Method\nThe control policy maps camera observations and language instructions into smooth actuator trajectories across closed-loop manipulation episodes. Sim-to-real transfer uses domain randomization.",
                "Results\nOn unseen tabletop grasping tasks the robot achieved 91.2% success rate compared to 68.4% for behavioral cloning baselines. Limitations include slower recovery after severe occlusion.",
            ],
            "Closed-Loop Embodied Policy",
        )
        struct = parse_paper_structure(raw_pdf=raw)
        self.assertEqual(struct["domain"], "robotics")
        lec = build_deep_lecture("test-rob", struct, use_llm=False)
        mech = next(c for c in lec["chapters"] if c["id"] == "ch-06-mechanism")
        self.assertEqual(mech["scene"]["archetype"], "robotics")

    def test_unique_explanations_across_papers(self):
        raw_a = _make_pdf(["Abstract\nWe propose a diffusion model using Gaussian noise schedules for image generation with 3.17 FID on CIFAR-10."], "Diffusion Paper")
        raw_b = _make_pdf(["Abstract\nWe design a distributed GPU KV cache scheduler that lowers inference latency by 45% and improves cluster throughput."], "Systems Paper")
        lec_a = build_deep_lecture("a", parse_paper_structure(raw_pdf=raw_a), use_llm=False)
        lec_b = build_deep_lecture("b", parse_paper_structure(raw_pdf=raw_b), use_llm=False)
        self.assertNotEqual(lec_a["domain"], lec_b["domain"])
        self.assertNotEqual(lec_a["chapters"][0]["narration"], lec_b["chapters"][0]["narration"])


class LectureApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.tmp.close()
        os.environ["PAPERLOOP_DB"] = self.tmp.name
        os.environ["PAPERLOOP_DISABLE_SYNC"] = "1"
        from server import app as srv
        srv.DB = srv.Path(self.tmp.name)
        srv.setup()
        self.client = TestClient(srv.app)
        # Initialize session cookie
        self.assertEqual(self.client.get("/api/state").status_code, 200)

    def tearDown(self):
        try:
            os.unlink(self.tmp.name)
        except OSError:
            pass

    def test_async_lecture_generate_poll_cache_and_delete(self):
        res = self.client.get("/api/lectures/attention")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "missing")

        start = self.client.post("/api/lectures/attention/generate", json={"force": False})
        self.assertEqual(start.status_code, 200)
        self.assertIn(start.json()["status"], ("queued", "running", "ready"))

        data = None
        for _ in range(40):
            poll = self.client.get("/api/lectures/attention")
            self.assertEqual(poll.status_code, 200)
            data = poll.json()
            if data["status"] == "ready":
                break
            time.sleep(0.1)

        self.assertIsNotNone(data)
        self.assertEqual(data["status"], "ready")
        lec = data["lecture"]
        self.assertGreaterEqual(lec["chapterCount"], 12)
        self.assertEqual(lec["domain"], "transformer")
        self.assertIn("figures", lec)
        self.assertIn("tables", lec)
        self.assertIn("equations", lec)
        self.assertIn("mindMap", lec)
        self.assertIn("cheatSheet", lec)
        self.assertIn("coverage", lec)
        self.assertIn("verification", lec)

        # Cached second call returns immediately
        cached = self.client.post("/api/lectures/attention/generate", json={"force": False})
        self.assertEqual(cached.json()["status"], "ready")

        # Delete clears cache
        deleted = self.client.delete("/api/lectures/attention")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get("/api/lectures/attention").json()["status"], "missing")

    def test_unified_schema_multidomain_and_scanned_pdf(self):
        from server.lecture_engine import build_deep_lecture
        from server.paper_parser import parse_paper_structure

        samples = [
            (
                "systems",
                {
                    "id": "raft-sys",
                    "title": "In Search of an Understandable Consensus Algorithm",
                    "authors": "Ongaro, Ousterhout",
                    "year": 2014,
                    "venue": "USENIX ATC",
                    "abstract": "Raft decomposes consensus into leader election, log replication, and safety across distributed cluster nodes.",
                    "summary": "Distributed consensus via leader election, AppendEntries RPC, and Raft state machine replication.",
                    "slides": [{"title": "Leader Election", "say": "Followers time out and become candidates.", "facts": ["3.8ms heartbeat"]}],
                    "figs": [{"caption": "Figure 1: Raft server state transitions between Follower, Candidate, and Leader."}],
                },
            ),
            (
                "rl",
                {
                    "id": "ppo-rl",
                    "title": "Proximal Policy Optimization Algorithms",
                    "authors": "Schulman et al.",
                    "year": 2017,
                    "venue": "arXiv",
                    "abstract": "We propose clipped surrogate objectives for reinforcement learning agents interacting with environments.",
                    "summary": "PPO constrains policy updates using clipped probability ratios and advantage estimates.",
                    "slides": [{"title": "Clipped Objective", "say": "Clip ratio r_t(theta) within [1-eps, 1+eps].", "facts": ["eps=0.2"]}],
                    "figs": [],
                },
            ),
            (
                "classic_ml",
                {
                    "id": "convex-math",
                    "title": "Sublinear Convergence of Stochastic Mirror Descent",
                    "authors": "A. Researcher",
                    "year": 2022,
                    "venue": "SIAM",
                    "abstract": "We prove O(1/sqrt(T)) convergence bounds for Bregman divergence mirror descent on convex domains.",
                    "summary": "Theoretical convergence proof using Bregman divergence and convex duality.",
                    "slides": [],
                    "figs": [],
                },
            ),
        ]

        seen_titles = set()
        for expected_domain, paper in samples:
            struct = parse_paper_structure(raw_pdf=None, title=paper["title"], paper_dict=paper)
            lec = build_deep_lecture(paper, struct)
            self.assertEqual(lec["domain"], expected_domain)
            self.assertGreaterEqual(lec["chapterCount"], 8)
            self.assertTrue(len(lec["mindMap"]["branches"]) >= 4)
            self.assertEqual(len(lec["cheatSheet"].keys()), 11)
            self.assertIn("sections", lec["coverage"])
            self.assertIn("figures", lec["coverage"])
            self.assertIn("equations", lec["coverage"])
            # 3-level equation explanations
            for eq in lec["equations"]:
                self.assertIn("levels", eq)
                self.assertIn("beginner", eq["levels"])
                self.assertIn("intermediate", eq["levels"])
                self.assertIn("advanced", eq["levels"])
            seen_titles.add(lec["chapters"][0]["narration"])

        # Different papers produce distinct narrations
        self.assertEqual(len(seen_titles), len(samples))

        # Scanned/empty-text PDF detection
        import fitz

        doc = fitz.open()
        doc.new_page()
        scan_bytes = doc.tobytes()
        doc.close()
        parsed = parse_paper_structure(
            raw_pdf=scan_bytes,
            title="Scanned Paper",
            paper_dict={"id": "scan-test", "title": "Scanned Paper"},
        )
        self.assertTrue(parsed["needsOcr"])


if __name__ == "__main__":
    unittest.main()

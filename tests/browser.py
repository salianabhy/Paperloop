"""Exercise production server and the self-contained offline build with a disposable DB."""

import os
import tempfile
import threading
import time
from pathlib import Path
import socket

import uvicorn
from playwright.sync_api import sync_playwright, expect
from .test_api import sample_pdf, backend


def run(browser, url, offline):
    errors = []
    ctx = browser.new_context(viewport={"width": 1390, "height": 900}, offline=offline)
    page = ctx.new_page()
    page.set_default_timeout(5500)
    page.on(
        "response",
        lambda r: (
            errors.append(f"{r.status} {r.url}")
            if r.status >= 400 and "/api/" in r.url
            else None
        ),
    )
    page.on("pageerror", lambda exc: (errors.append(str(exc)), print("ERROR", exc)))
    page.on(
        "console",
        lambda msg: print(msg.type, msg.text[:200]) if msg.type == "error" else None,
    )

    def button(name):
        return page.get_by_role("button", name=name, exact=True).first

    def click(name):
        button(name).click()
        page.wait_for_timeout(170)

    def snap(label):
        if os.getenv("PAPERLOOP_SCREENSHOTS"):
            page.screenshot(
                path=os.path.join(
                    os.environ["PAPERLOOP_SCREENSHOTS"],
                    label + (".offline" if offline else "") + ".png",
                )
            )

    def no_overflow():
        assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")

    try:
        page.goto(url)
        expect(page.locator(".titleLine")).to_contain_text("Attention Is All You Need")
        page.wait_for_timeout(350)
        no_overflow()
        snap("home")
        click("Mute narration")
        click("Play explainer")
        expect(page.locator(".story")).to_contain_text("robot")
        page.wait_for_timeout(2050)
        snap("story")
        click("Pause explainer")
        click("Save paper")
        expect(button("Remove bookmark")).to_be_visible()
        click("Compare")
        expect(page.get_by_role("dialog")).to_contain_text("Datasets")
        click("Close")
        click("Ask Research AI")
        click("Research")
        click("Which datasets were used?")
        expect(page.locator(".answer")).to_contain_text("WMT 2014")
        expect(page.locator(".answer a")).to_have_attribute(
            "href", "https://arxiv.org/pdf/1706.03762#page=7"
        )
        snap("guide")
        click("Build a project")
        expect(page.locator(".idea")).to_have_count(3)
        click("Try visualizer")
        page.locator(".tokenRow button").nth(1).click()
        page.locator("#temperature").press("ArrowLeft")
        expect(page.locator(".playground")).to_contain_text("Row sum · 1.000")
        with page.expect_download() as starter:
            click("Download Python starter")
        source = Path(starter.value.path()).read_text()
        compile(source, "attention.py", "exec")
        assert "torch.softmax" in source
        click("Close")
        with page.expect_download() as file:
            click("Export roadmap")
        assert "## Roadmap" in Path(file.value.path()).read_text()
        click("Start project")
        page.locator(".step").first.click()
        expect(page.locator(".roadmap")).to_contain_text("25%")
        snap("project")
        page.reload()
        expect(page.locator(".roadmap")).to_contain_text("25%")
        click("Share progress")
        if not offline:
            page.locator("input[name=name]").fill("Test Student")
            page.locator("input[name=email]").fill("campus@example.org")
            page.locator("input[name=password]").fill("another-demo-123")
            page.locator("form .primary").click()
        page.locator("textarea").fill("An example project milestone.")
        click("Post locally" if offline else "Publish post")
        click("Community")
        expect(page.locator(".posts")).to_contain_text("An example project milestone.")
        page.locator(".join").first.click()
        expect(page.locator(".join").first).to_contain_text("Joined")
        snap("community")
        page.locator("nav button").nth(4).click()
        expect(page.locator(".library")).to_contain_text("Attention Is All You Need")
        click("Upload paper")
        page.locator("input[type=file]").set_input_files(
            {
                "name": "Corpus.pdf",
                "mimeType": "application/pdf",
                "buffer": sample_pdf(),
            }
        )
        click("Upload and read")
        expect(page.locator(".selector")).to_contain_text("orpus", timeout=10000)
        page.locator(".question input").fill("How many butterflies?")
        click("Ask question")
        expect(page.locator(".answer")).to_contain_text("149")
        snap("pdf")
        page.reload()
        expect(page.locator(".selector")).to_contain_text("orpus")
        click("Discover")
        expect(page.locator(".titleLine")).to_contain_text("Attention Is All You Need")
        click("My uploads")
        page.once("dialog", lambda dialog: dialog.accept())
        click("Delete PDF")
        expect(page.locator(".library")).to_contain_text("0 uploads")
        click("Discover")
        click("Robotics")
        expect(page.locator(".titleLine")).to_contain_text("RT-1")
        click("Save paper")
        page.reload()
        expect(button("Remove bookmark")).to_be_visible()
        click("Search papers")
        page.locator("dialog input").fill("nerf")
        page.locator(".results .item").first.click()
        expect(page.locator(".titleLine")).to_contain_text("NeRF")
        for w in (1024, 768, 390, 360):
            page.set_viewport_size({"width": w, "height": 820})
            no_overflow()
            snap("mobile" + str(w))
        click("Build a project")
        no_overflow()
        click("Research AI")
        no_overflow()
        click("Community")
        no_overflow()
        assert not errors, errors
        print(("Standalone" if offline else "Server") + " flow passed")
    except Exception:
        snap("failure")
        print(page.locator("body").inner_text()[-950:])
        raise
    finally:
        ctx.close()


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        backend.DB = Path(tmp) / "browser.db"
        backend.setup()
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        server = uvicorn.Server(
            uvicorn.Config(backend.app, port=port, log_level="error")
        )
        worker = threading.Thread(target=server.run, daemon=True)
        worker.start()
        for _ in range(150):
            if server.started:
                break
            time.sleep(0.03)
        assert server.started
        browser = pw.chromium.launch(
            executable_path=os.getenv("CHROME_BIN"), args=["--no-sandbox"]
        )
        try:
            run(browser, "http://127.0.0.1:" + str(port), False)
            run(
                browser,
                (backend.ROOT.parent / "frontend/dist/index.html").as_uri(),
                True,
            )
        finally:
            browser.close()
            server.should_exit = True
            worker.join(timeout=4)


if __name__ == "__main__":
    main()

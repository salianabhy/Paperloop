# Optional asset build command. Requires Python Playwright and Chromium.
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, os

root = Path(__file__).resolve().parent
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"), args=["--no-sandbox"]
    )
    tab = b.new_page()
    tab.add_script_tag(path=str(root / "art.js"))
    for id in "attention nerf diffusion vit bert robot rag resnet challenge".split():
        data = tab.evaluate(
            """id=>{let c=document.createElement('canvas'); c.width=id==='attention'?2000:id==='challenge'?700:1280;c.height=c.width*9/16;draw(c,id);return c.toDataURL('image/webp',.94).split(',')[1]}""",
            id,
        )
        (root.parent / "src" / "images" / (id + ".webp")).write_bytes(
            base64.b64decode(data)
        )
    b.close()

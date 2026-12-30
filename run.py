"""Bootstrap Paperloop on macOS, Windows or Linux. No Node runtime is needed."""

import argparse
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import threading
import venv
import webbrowser

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
DEPS = ROOT / "requirements.txt"


def ensure_install():
    if sys.version_info < (3, 10):
        raise SystemExit("Please install Python 3.10 or newer and run this file again.")
    if Path(sys.prefix).resolve() != VENV:
        if not PYTHON.exists():
            print("Creating a private Python environment…", flush=True)
            venv.EnvBuilder(with_pip=True).create(VENV)
        os.execv(str(PYTHON), [str(PYTHON), str(ROOT / "run.py"), *sys.argv[1:]])
    marker = VENV / ".paperloop-deps"
    fingerprint = hashlib.sha256(DEPS.read_bytes()).hexdigest()
    if not marker.is_file() or marker.read_text() != fingerprint:
        print("Installing the server dependencies…", flush=True)
        subprocess.check_call(
            [
                sys.executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "-r",
                str(DEPS),
            ]
        )
        marker.write_text(fingerprint)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--no-browser", action="store_true", help="Do not automatically open the app"
    )
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument(
        "--index",
        action="store_true",
        help="Build a local index of the eight arXiv PDFs first",
    )
    parser.add_argument(
        "--test", action="store_true", help="Run the backend tests and exit"
    )
    args = parser.parse_args()
    os.chdir(ROOT)
    ensure_install()
    if args.test:
        subprocess.check_call(
            [sys.executable, "-m", "unittest", "tests.test_api", "-v"]
        )
        return
    if args.index:
        from server.catalog import index_catalog

        index_catalog()
    import uvicorn
    from server.app import app

    url = f"http://127.0.0.1:{args.port}"
    print(f"\nPaperloop is opening at {url}\nPress Ctrl+C to stop.\n", flush=True)
    if not args.no_browser:
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    uvicorn.run(app, host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()

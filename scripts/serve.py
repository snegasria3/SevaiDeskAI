"""Run the prebuilt local demo in a single process on loopback."""

import os

from uvicorn import run

from backend.app.settings import ROOT


def main() -> None:
    if not (ROOT / "frontend/dist/index.html").is_file():
        raise SystemExit("Build the frontend first with npm run build from frontend/")
    os.environ["PERMITTED_ORIGIN"] = "http://127.0.0.1:8172"
    os.environ["DEMO_MODE"] = "true"
    run("backend.app.main:app", host="127.0.0.1", port=8172, workers=1, access_log=False)


if __name__ == "__main__":
    main()

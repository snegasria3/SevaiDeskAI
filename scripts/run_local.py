"""Build the current frontend, then run or reconnect to the local synthetic demo."""

import os
import shutil
import subprocess

import httpx

from backend.app.settings import ROOT


def main():
    os.chdir(ROOT)
    os.environ.update(
        SARVAM_API_KEY="", SARVAM_PROCESS_CALL_LIMIT="0", SARVAM_MAX_CALLS_PER_TURN="0"
    )
    # Operator mode: this launcher binds to this computer only.
    os.environ.setdefault("LOCAL_UPLOADS", "true")
    os.environ.setdefault("VAULT_ENABLED", "true")
    local = ROOT / ".tools/node/node_modules/node-win-x64/bin"
    if local.exists():
        os.environ["PATH"] = str(local) + os.pathsep + os.environ["PATH"]
    web = ROOT / "frontend"
    vite = web / "node_modules/vite/bin/vite.js"
    node = shutil.which("node")
    if not vite.is_file() or not node:
        raise SystemExit("Install Node 22 and run npm ci in frontend first. See README.md.")
    url = "http://127.0.0.1:8172/"
    with httpx.Client(base_url=url, timeout=4, trust_env=False) as client:
        try:
            health = client.get("api/health")
        except httpx.ConnectError:
            running = False
        else:
            if health.status_code != 200 or "SevaiDesk AI" not in client.get("").text:
                raise SystemExit(
                    "Port 8172 is in use by another server. Leave it running and check your port settings."
                )
            if client.get("api/assistant/usage").status_code == 404:
                raise SystemExit(
                    "An older SevaiDesk backend is running on 8172. Stop it in its "
                    "original terminal with Ctrl+C, then rerun this command."
                )
            running = True
    subprocess.run([node, str(vite), "build"], cwd=web, check=True)
    if running:
        print(f"SevaiDesk is already running. Refresh {url}", flush=True)
        return
    print(
        f"Open {url} after startup. Keep this terminal open. Ctrl+C stops the server.", flush=True
    )
    from .serve import main as serve

    serve()


if __name__ == "__main__":
    main()

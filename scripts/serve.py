"""Run SevaiDesk on this computer: python -m scripts.serve [port]"""

import sys

import uvicorn

from backend.main import create_app

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8200
    print(f"SevaiDesk: http://localhost:{port}")
    uvicorn.run(create_app(), host="127.0.0.1", port=port, access_log=False, proxy_headers=False)

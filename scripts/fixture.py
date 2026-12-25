"""Expose only the neutral local training page at its exact authorized path."""

from fastapi import FastAPI
from fastapi.responses import FileResponse
from uvicorn import run

from backend.app.settings import ROOT

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)


@app.get("/browser-form.html")
async def form():
    return FileResponse(ROOT / "fixtures/browser-form.html", headers={"Cache-Control": "no-store"})


if __name__ == "__main__":
    run(app, host="127.0.0.1", port=4174, access_log=False)

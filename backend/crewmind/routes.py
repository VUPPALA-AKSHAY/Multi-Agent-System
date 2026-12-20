"""FastAPI routes, streamed workflow events, and static UI serving."""
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import provider
from .models import Task
from .workflow import ROLES, build_graph

app = FastAPI(title="CrewMind")
graph = build_graph()
FRONTEND = Path(__file__).resolve().parents[2] / "frontend"


@app.get("/api/health")
def health():
    return {"configured": bool(provider.ACCOUNT and provider.TOKEN), "model": provider.MODEL}


@app.post("/api/run")
async def run(task: Task):
    if not health()["configured"]:
        raise HTTPException(503, "Add Cloudflare credentials to .env and restart CrewMind.")

    async def events():
        try:
            async for update in graph.astream({"brief": task.brief}, stream_mode="updates"):
                for name, fields in update.items():
                    text = fields[ROLES[name][0]]
                    yield json.dumps({"agent": name, "text": text}) + "\n"
        except Exception:
            yield json.dumps({"error": "The agent could not finish. Try a shorter brief or check Cloudflare."}) + "\n"

    return StreamingResponse(
        events(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")

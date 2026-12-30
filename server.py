"""Local API. The packaged browser app also works without starting this process."""
import json
import subprocess
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parent
app = FastAPI(title="ForecastIQ local analytics", version="1.0.0",
              docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])


class Options(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    kind: Literal["sma", "rsi", "breakout", "momentum", "pair", "neural", "hold"] = "sma"
    fast: int = Field(10, ge=2, le=100)
    slow: int = Field(35, ge=3, le=250)
    capital: float = Field(1000000, ge=100, le=1e9)
    fee: float = Field(5, ge=0, le=500)
    slip: float = Field(5, ge=0, le=500)
    allocation: int = Field(100, ge=1, le=100)
    span: int = Field(252, ge=0, le=6000)
    stop: float = Field(0, ge=0, le=90)


class Job(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["budget", "backtest", "demand", "research", "compare"] = "backtest"
    csv: str | None = Field(None, max_length=4000000)
    item: str | None = Field(None, max_length=400)
    options: Options = Field(default_factory=Options)


@app.middleware("http")
async def only_local(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        return JSONResponse({"error": "Cross-origin requests disabled"}, status_code=403)
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdecimal() or len(length)>8 or int(length)>5000000:
            return JSONResponse({"error": "Limit of 5 MB per request"}, status_code=413)
        if request.headers.get("content-type","").split(";")[0] != "application/json":
            return JSONResponse({"error": "JSON required"},status_code=415)
    return await call_next(request)


@app.get("/")
def dashboard():
    return FileResponse(ROOT / "dist" / "index.html")


@app.get("/health")
def health():
    return {"status": "ready", "trading": "simulated"}


@app.post("/api/analyze")
def analyze(job: Job):
    try:
        proc = subprocess.run(["node", "cli.mjs"], input=job.model_dump_json(),
                              capture_output=True, text=True, encoding="utf-8",
                              cwd=ROOT, timeout=45, check=False)
        result = json.loads(proc.stdout)
    except (OSError, subprocess.TimeoutExpired, ValueError):
        raise HTTPException(503, "Analytics runtime unavailable or timed out") from None
    if proc.returncode:
        raise HTTPException(422, result.get("error", "Check input"))
    return result


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8765)

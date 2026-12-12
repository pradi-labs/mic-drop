"""Mic Drop analysis service.

Day 1: health check and the /analyze contract only. Real analysis lands on Tue 15 and Wed 16
(docs/plan.md section 1.7). The browser never calls this directly: the Next.js route
/api/analyze forwards requests and adds ANALYSIS_TOKEN, so the Space can stay private.
"""

import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

ANALYZER_VERSION = "0.0.1"

app = FastAPI(title="Mic Drop analysis", version=ANALYZER_VERSION)


def require_token(authorization: str = Header(default="")) -> None:
    expected = os.environ.get("ANALYSIS_TOKEN", "")
    given = authorization.removeprefix("Bearer ").strip()
    if not expected or not hmac.compare_digest(given, expected):
        raise HTTPException(status_code=401, detail="bad or missing token")


class AnalyzeRequest(BaseModel):
    recording_id: str


@app.get("/health")
def health() -> dict:
    return {"ok": True, "analyzer_version": ANALYZER_VERSION}


@app.post("/analyze", dependencies=[Depends(require_token)])
def analyze(req: AnalyzeRequest) -> dict:
    raise HTTPException(status_code=501, detail="analysis not built yet (Tue 15 Dec)")

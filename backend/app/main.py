import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

load_dotenv()

from app.routers import advisor, analytics, macro, transactions, upload

DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
FRONTEND_DIST = Path(os.getenv("BUFFETT_FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))

app = FastAPI(title="Баффет 2.0 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("BUFFETT_CORS_ORIGINS", DEFAULT_ORIGINS).split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def frontend_cache_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/assets/"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif not path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


app.include_router(macro.router, prefix="/api")

# Выписку разбирает браузер, поэтому принимать её серверу незачем: этих адресов на сайте нет.
# Серверная версия включается только в тестах, она служит эталоном для разбора в браузере.
if os.getenv("BUFFETT_SERVER_ANALYSIS", "").lower() == "true":
    for router in (upload.router, transactions.router, analytics.router, advisor.router):
        app.include_router(router, prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok"}


if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")


if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.environ.get("PORT", 8000)), reload=True)

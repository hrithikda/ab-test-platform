from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from db import init_db
from routers import experiments, stats, upload


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="A/B Test & Experimentation Platform",
    description="End-to-end experimentation framework for test design, power analysis, and statistical inference",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(experiments.router)
app.include_router(stats.router)
app.include_router(upload.router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "ab-test-platform"}
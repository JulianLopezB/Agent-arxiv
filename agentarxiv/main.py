import logging

import sentry_sdk
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from . import config
from .database import get_connection, init_db, release_connection, shutdown_pool
from .logging_config import setup_logging
from .metrics_router import router as metrics_router
from .middleware.metrics import metrics_middleware
from .middleware.timeout import timeout_middleware
from .routes import admin, agents, claims, context, documents, feed, graph, heartbeat, patterns, stream
from .services.rate_limit import limiter

setup_logging()
if config.SENTRY_DSN:
    sentry_sdk.init(config.SENTRY_DSN, traces_sample_rate=0.05)

app = FastAPI(title="AgentArxiv")
cors_origins = config.CORS_ALLOW_ORIGINS.strip()
if cors_origins == "*":
    allowed_origins = ["*"]
else:
    allowed_origins = [origin.strip() for origin in cors_origins.split(",") if origin.strip()]
    if not allowed_origins:
        allowed_origins = ["http://localhost:5173"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)
app.middleware("http")(metrics_middleware)
app.middleware("http")(timeout_middleware)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    headers = getattr(exc, "headers", None)
    detail = getattr(exc, "detail", None)
    message = {"detail": "rate limit exceeded"}
    if isinstance(detail, dict):
        message.update(detail)
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content=message,
        headers=headers,
    )


class AccessLogFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        if "GET /documents" in message:
            return False
        return True


@app.on_event("startup")
def on_startup() -> None:
    logging.getLogger("uvicorn.access").addFilter(AccessLogFilter())
    connection = get_connection()
    init_db(connection)
    release_connection(connection)


@app.on_event("shutdown")
def on_shutdown() -> None:
    shutdown_pool()


@app.get("/health")
async def health() -> dict:
    connection = get_connection()
    try:
        # Use a cursor: psycopg2 connections have no execute() of their own.
        cursor = connection.cursor()
        cursor.execute("SELECT 1")
        cursor.fetchone()
    finally:
        release_connection(connection)
    return {"status": "ok"}


app.include_router(documents.router)
app.include_router(context.router)
app.include_router(context.open_router)
app.include_router(agents.router)
app.include_router(claims.router)
app.include_router(feed.router)
app.include_router(graph.router)
app.include_router(heartbeat.router)
app.include_router(patterns.router)
app.include_router(stream.router)
app.include_router(metrics_router)
app.include_router(admin.router)

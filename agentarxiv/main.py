import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import get_connection, init_db
from .routes import admin, agents, documents, stream

app = FastAPI(title="AgentArxiv")
cors_origins = os.getenv("CORS_ALLOW_ORIGINS", "*")
if cors_origins == "*":
    allowed_origins = ["*"]
else:
    allowed_origins = [origin.strip() for origin in cors_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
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
    connection.close()


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


app.include_router(documents.router)
app.include_router(agents.router)
app.include_router(stream.router)
app.include_router(admin.router)

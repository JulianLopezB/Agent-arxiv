import logging

from fastapi import FastAPI

from .database import get_connection, init_db
from .routes import admin, documents, stream

app = FastAPI(title="AgentArxiv")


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
app.include_router(stream.router)
app.include_router(admin.router)

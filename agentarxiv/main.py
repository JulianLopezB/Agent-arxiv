from fastapi import FastAPI

from .database import get_connection, init_db
from .routes import admin, documents, stream

app = FastAPI(title="AgentArxiv")


@app.on_event("startup")
def on_startup() -> None:
    connection = get_connection()
    init_db(connection)
    connection.close()


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


app.include_router(documents.router)
app.include_router(stream.router)
app.include_router(admin.router)

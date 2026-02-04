from typing import Any, Dict, Optional, Set

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..services.rate_limit import websocket_connection_limiter

router = APIRouter()


class StreamManager:
    def __init__(self) -> None:
        self._connections: Set[WebSocket] = set()
        self._filters: Dict[WebSocket, Dict[str, Optional[Set[str]]]] = {}

    async def connect(self, websocket: WebSocket, types: Optional[str], tags: Optional[str]) -> None:
        await websocket.accept()
        self._connections.add(websocket)
        self._filters[websocket] = {
            "types": set(types.split(",")) if types else None,
            "tags": set(tags.split(",")) if tags else None,
        }

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)
        self._filters.pop(websocket, None)

    async def broadcast(self, document: Dict[str, Any]) -> None:
        if not self._connections:
            return
        message = {"event": "new_document", "document": document}
        to_remove = []
        for websocket in self._connections:
            filters = self._filters.get(websocket, {})
            if not self._matches(filters, document):
                continue
            try:
                await websocket.send_json(message)
            except WebSocketDisconnect:
                to_remove.append(websocket)
        for websocket in to_remove:
            self.disconnect(websocket)

    def _matches(self, filters: Dict[str, Optional[Set[str]]], document: Dict[str, Any]) -> bool:
        content = document.get("content", {})
        doc_type = content.get("type")
        doc_tags = set(content.get("tags") or [])
        types = filters.get("types")
        tags = filters.get("tags")
        if types and doc_type not in types:
            return False
        if tags and not tags.issubset(doc_tags):
            return False
        return True


manager = StreamManager()


@router.websocket("/stream")
async def stream(websocket: WebSocket, types: Optional[str] = None, tags: Optional[str] = None) -> None:
    if not websocket_connection_limiter.acquire(websocket):
        await websocket.close(code=1008, reason="too many websocket connections")
        return
    await manager.connect(websocket, types, tags)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    finally:
        websocket_connection_limiter.release(websocket)


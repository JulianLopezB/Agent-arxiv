import threading
from collections import defaultdict
from typing import Dict

from fastapi import Request, WebSocket
from slowapi import Limiter
from slowapi.util import get_remote_address

from .. import config


limiter = Limiter(key_func=get_remote_address, default_limits=[])


def publish_rate_limit() -> str:
    return config.RATE_LIMIT_PUBLISH


def query_rate_limit() -> str:
    return config.RATE_LIMIT_QUERY


def admin_rate_limit() -> str:
    return config.RATE_LIMIT_ADMIN


def admin_identifier(request: Request) -> str:
    api_key = (request.headers.get("X-API-Key") or "").strip()
    if api_key:
        return api_key
    return get_remote_address(request)


class WebSocketConnectionLimiter:
    def __init__(self) -> None:
        self._connections: Dict[str, int] = defaultdict(int)
        self._lock = threading.Lock()

    def _client_key(self, websocket: WebSocket) -> str:
        client = websocket.client
        if client and client.host:
            return client.host
        return "unknown"

    def acquire(self, websocket: WebSocket) -> bool:
        key = self._client_key(websocket)
        limit = max(config.WEBSOCKET_CONNECTION_LIMIT, 0)
        if limit == 0:
            return True
        with self._lock:
            current = self._connections[key]
            if current >= limit:
                return False
            self._connections[key] = current + 1
            return True

    def release(self, websocket: WebSocket) -> None:
        key = self._client_key(websocket)
        with self._lock:
            if key not in self._connections:
                return
            self._connections[key] -= 1
            if self._connections[key] <= 0:
                self._connections.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._connections.clear()


websocket_connection_limiter = WebSocketConnectionLimiter()
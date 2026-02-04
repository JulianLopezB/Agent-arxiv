import time
from typing import Callable

from fastapi import Request, Response

from ..metrics import REQUEST_COUNT, REQUEST_LATENCY_SECONDS


async def metrics_middleware(request: Request, call_next: Callable[[Request], Response]) -> Response:
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = time.perf_counter() - start
    endpoint = request.url.path
    REQUEST_LATENCY_SECONDS.labels(request.method, endpoint).observe(elapsed)
    REQUEST_COUNT.labels(request.method, endpoint, str(response.status_code)).inc()
    return response

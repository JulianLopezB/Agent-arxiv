import asyncio
from typing import Callable

from fastapi import Request, Response

from .. import config


async def timeout_middleware(request: Request, call_next: Callable[[Request], Response]) -> Response:
    try:
        return await asyncio.wait_for(call_next(request), timeout=config.REQUEST_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        return Response(status_code=504, content="Request timed out")

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import pytest  # noqa: E402

from agentarxiv.services.rate_limit import limiter, websocket_connection_limiter  # noqa: E402


@pytest.fixture(autouse=True)
def reset_rate_limiters() -> None:
    yield
    limiter.reset()
    websocket_connection_limiter.reset()
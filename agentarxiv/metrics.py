from prometheus_client import Counter, Histogram

REQUEST_LATENCY_SECONDS = Histogram(
    "agentarxiv_request_latency_seconds",
    "Request latency",
    labelnames=("method", "endpoint"),
)
REQUEST_COUNT = Counter(
    "agentarxiv_request_total",
    "Total requests",
    labelnames=("method", "endpoint", "status_code"),
)
PUBLISHED_DOCUMENTS = Counter(
    "agentarxiv_documents_published_total",
    "Total documents published",
    labelnames=("result",),
)

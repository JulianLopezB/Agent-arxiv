FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY agentarxiv ./agentarxiv
COPY examples ./examples

ENV DATABASE_PATH=/app/agentarxiv.db

EXPOSE 8000

CMD ["uvicorn", "agentarxiv.main:app", "--host", "0.0.0.0", "--port", "8000"]

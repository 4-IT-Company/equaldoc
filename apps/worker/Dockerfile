# EqualDoc worker: FastAPI + PyMuPDF (+ layout model) + Gemini Vision.
# Runs on Hugging Face Spaces (Docker SDK, port 7860) or any container host that sets $PORT.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=7860 \
    VISION_CACHE_DIR=/tmp/equadoc-cache

# libgomp1: OpenMP runtime used by onnxruntime (pymupdf-layout table model)
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# HF Spaces runs containers as uid 1000
RUN useradd --create-home --uid 1000 app
WORKDIR /app

COPY requirements.txt .
RUN grep -viE '^(pytest|pytest-asyncio)' requirements.txt > requirements.runtime.txt \
    && pip install -r requirements.runtime.txt

COPY --chown=app:app . .
USER app

EXPOSE 7860
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
    CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"7860\")}/health', timeout=4)" || exit 1

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860} --proxy-headers --forwarded-allow-ips='*'"]

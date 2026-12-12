# Hugging Face Space (Docker SDK). Spaces expect the app on port 7860 and a non-root user.
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv

RUN useradd -m -u 1000 user
USER user
WORKDIR /home/user/app

COPY --chown=user pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY --chown=user app ./app

EXPOSE 7860
CMD ["/home/user/app/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]

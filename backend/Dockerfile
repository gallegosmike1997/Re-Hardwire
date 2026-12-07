# Re-Hardwire backend production image.
#
# torch is installed first from the CPU-only wheel index: the default
# linux wheel bundles CUDA runtime libraries and would grow the image by
# several gigabytes for a dependency the routing engine only uses for
# sentence embeddings.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt ./

RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt

COPY . .

# /app/data holds the analytics JSON store and generated audio; it is a
# mounted volume in production.
RUN mkdir -p /app/data /app/audio \
    && useradd --create-home --shell /usr/sbin/nologin appuser \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"

# Production boots through the APP_ENV=production guard: stable AUTH_SECRET,
# FIELD_ENCRYPTION_KEY, and Alembic migrations are enforced in the lifespan
# (see app/core/database.prepare_database). Override with --workers to scale.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

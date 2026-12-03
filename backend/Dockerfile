FROM python:3.11-slim@sha256:61e01f72680f86a5279ad510818ab7b2ee9f049822589d4e34e33e044360356c

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --require-hashes -r requirements.txt

COPY . .

RUN groupadd --system --gid 10001 tnl \
    && useradd --system --uid 10001 --gid tnl --no-create-home tnl \
    && install -d -o tnl -g tnl -m 0750 /data/media
ENV PYTHONDONTWRITEBYTECODE=1
ENV MEDIA_DIR=/data/media
USER 10001:10001
EXPOSE 8001

HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
    CMD curl -sf http://localhost:8001/api/health || exit 1

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8001", "--proxy-headers", "--forwarded-allow-ips", "172.16.0.0/12"]

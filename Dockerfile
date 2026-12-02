# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM python:3.11-slim-bookworm AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONNOUSERSITE=1 \
    DOWNLY_ENVIRONMENT=production \
    DOWNLY_SERVE_FRONTEND=true
WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt \
    && useradd --create-home --uid 10001 downly
COPY backend/app ./backend/app
COPY --from=frontend /build/dist ./dist
USER downly
EXPOSE 8000
# One process: jobs, capacity limits and rate-limit buckets are intentionally in memory.
# Forwarded headers are parsed ONLY by our explicit trusted-proxy policy.
CMD ["sh", "-c", "exec python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --timeout-graceful-shutdown 15 --no-access-log --no-proxy-headers"]

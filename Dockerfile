# ── Stage 1: build React ──────────────────────────────────────────────────────
FROM node:20-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci
COPY frontend/ .
RUN npm run build

# ── Stage 2: Python app ───────────────────────────────────────────────────────
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY db ./db
COPY app.py store.py model_v2.py model_v2_fitted.json sales_curves.json ./
COPY --from=frontend /app/frontend/dist ./frontend/dist
EXPOSE 5000
CMD gunicorn app:app --bind 0.0.0.0:${PORT:-5000}

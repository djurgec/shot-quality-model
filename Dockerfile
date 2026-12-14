# --- frontend build ---------------------------------------------------------
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- runtime ----------------------------------------------------------------
FROM python:3.11-slim

WORKDIR /code
COPY requirements.txt requirements.txt
RUN pip3 --no-cache-dir install -r requirements.txt

COPY models ./models
COPY shared ./shared
COPY app ./app
COPY --from=web /web/dist ./frontend/dist

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

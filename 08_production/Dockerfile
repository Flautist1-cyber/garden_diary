FROM python:3.12-slim

WORKDIR /app

# Копируем сервер, схему и тесты
COPY server.py .
COPY schema_production.sql .
COPY test_prod.py .

# Порт (production — 8770, не путать с MVP 8765)
EXPOSE 8770

# Data-каталог для SQLite + media (монтируется volume)
RUN mkdir -p /data

# Health-check
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8770/api/health')" || exit 1

# Запуск (fresh + seed при первом старте, потом — существующая БД)
ENTRYPOINT ["python3", "server.py"]
CMD ["--fresh", "--port", "8770", "--db", "/data/garden_prod.db", "--media", "/data/media_prod"]

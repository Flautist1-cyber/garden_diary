FROM python:3.12-slim

WORKDIR /app

# Копируем сервер, схему и сид
COPY server.py .
COPY schema_sqlite.sql .
COPY API.md .

# Порт
EXPOSE 8765

# Health-check
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/api/health')" || exit 1

# Запуск
ENTRYPOINT ["python3", "server.py"]
CMD ["--fresh", "--port", "8765"]

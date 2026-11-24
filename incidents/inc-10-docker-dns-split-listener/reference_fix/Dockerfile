FROM python:3.12-slim

RUN useradd --create-home --uid 10001 appuser

WORKDIR /app

COPY --chown=appuser:appuser consumer_api.py /app/consumer_api.py

USER appuser

EXPOSE 8080

CMD ["python", "consumer_api.py", "--host", "0.0.0.0", "--port", "8080"]

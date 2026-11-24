FROM python:3.12-slim

WORKDIR /app

COPY . .

USER root

EXPOSE 8080

CMD ["python", "consumer_api.py", "--host", "127.0.0.1", "--port", "8080"]

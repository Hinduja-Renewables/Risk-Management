# Use an official Python runtime as a parent image
FROM python:3.11-slim

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE 1
ENV PYTHONUNBUFFERED 1

# Set work directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    libpq-dev \
    gcc \
    cron \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt

# Copy project
COPY . /app/



# Make entrypoint executable
RUN chmod +x /app/docker-entrypoint.sh

# Expose port
EXPOSE 8000

# Set entrypoint
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]

# Uvicorn workers under gunicorn: ASGI (so /ws/live/ works) with gunicorn's
# process supervision. Websockets are long-lived, hence the generous timeout.
CMD ["gunicorn", "core.asgi:application", "--bind", "0.0.0.0:8000", "--worker-class", "core.gunicorn_worker.RiskUvicornWorker", "--workers", "3", "--timeout", "120"]

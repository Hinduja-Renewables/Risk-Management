#!/bin/bash

# Exit immediately if a command exits with a non-zero status
set -e

echo "Running migrations..."
python manage.py migrate --noinput

echo "Collecting static files..."
python manage.py collectstatic --noinput

echo "Initializing admin user..."
python init_admin.py

echo "Seeding risk data (skipped automatically if already seeded)..."
python seed_risk_data.py "${SEED_FILE:-HREPL_RiskRegister_Apr2026.xlsm}"

# Export environment variables for cron jobs so they have DB and app configs
printenv | grep -E '^(DB_|POSTGRES_|REDIS_|SECRET_|DJANGO_|EMAIL_|FRONTEND_|AWS_|ADMIN_|SEED_)' > /etc/environment || true

# Setup crontab and start cron daemon
echo "Configuring cron jobs..."
python manage.py crontab remove || true
python manage.py crontab add || true
service cron start || true

# Execute the CMD from Dockerfile
exec "$@"

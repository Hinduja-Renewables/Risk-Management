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

# Execute the CMD from Dockerfile
exec "$@"

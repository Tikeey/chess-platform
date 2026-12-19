#!/bin/sh
set -e

python manage.py migrate --noinput
# Fills an empty database only; a database that already has users is never touched.
python manage.py seed_demo
exec python manage.py runserver 0.0.0.0:8000

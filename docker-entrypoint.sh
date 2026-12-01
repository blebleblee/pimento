#!/bin/sh
set -eu

: "${APP_PASSWORD:?Set APP_PASSWORD}"
: "${AUTH_SECRET:?Set AUTH_SECRET}"
: "${DATABASE_URL:?Set DATABASE_URL}"
umask 077

echo "Applying database schema..."
./node_modules/.bin/prisma db push --skip-generate

exec "$@"

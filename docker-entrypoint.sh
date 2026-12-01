#!/bin/sh
set -e

# Run database migrations or push schema to SQLite DB
echo "Applying database schema..."
npx prisma db push --skip-generate

# Execute the container CMD
exec "$@"

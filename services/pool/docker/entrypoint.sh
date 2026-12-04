#!/bin/sh
set -e

echo "=== Qaspa Pool Starting ==="

# Run Prisma migrations if available
if [ -d "./prisma" ] && [ -f "./node_modules/.bin/prisma" ]; then
  echo "Running Prisma migrations..."
  npx prisma migrate deploy 2>/dev/null || echo "No Prisma migrations to deploy or not configured"
fi

# Check if SQL migrations should be run (when APPLY_SQL_MIGRATIONS=true)
if [ "$APPLY_SQL_MIGRATIONS" = "true" ]; then
  echo "Running SQL migrations..."

  # Check if psql is available
  if command -v psql >/dev/null 2>&1; then
    # Parse DATABASE_URL for psql connection
    if [ -n "$DATABASE_URL" ]; then
      for migration in ./sql/migrations/*.sql; do
        if [ -f "$migration" ]; then
          echo "Applying migration: $migration"
          psql "$DATABASE_URL" -f "$migration" 2>/dev/null || echo "Migration already applied or failed: $migration"
        fi
      done
    else
      echo "WARNING: DATABASE_URL not set, skipping SQL migrations"
    fi
  else
    echo "WARNING: psql not available, skipping SQL migrations"
  fi
fi

echo "Starting pool application..."
exec node dist/index.js

#!/bin/bash
set -e

echo "=== Resetting Database ==="
echo "WARNING: This will delete all indexed data!"
read -p "Are you sure? (y/N) " -n 1 -r
echo

if [[ $REPLY =~ ^[Yy]$ ]]; then
    cd "$(dirname "$0")/.."

    # Stop db-filler first
    echo "Stopping db-filler..."
    docker compose stop db-filler

    # Drop and recreate database
    echo "Dropping database..."
    docker compose exec -T postgres psql -U qaspa -c "DROP DATABASE IF EXISTS qaspa;"

    echo "Creating database..."
    docker compose exec -T postgres psql -U qaspa -c "CREATE DATABASE qaspa;"

    # Run migrations if rest-api is running
    if docker compose ps rest-api | grep -q "running"; then
        echo "Running migrations..."
        docker compose exec rest-api /app/api migrate || echo "Migration command not available"
    fi

    # Restart db-filler
    echo "Restarting db-filler..."
    docker compose start db-filler

    echo ""
    echo "Database reset complete!"
    echo "The indexer will now start reindexing from scratch."
else
    echo "Cancelled."
fi

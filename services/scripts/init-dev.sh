#!/bin/bash
set -e

echo "=== Initializing Qaspa Explorer Development Environment ==="

# Check Docker
if ! command -v docker &> /dev/null; then
    echo "Error: Docker is not installed"
    exit 1
fi

if ! command -v docker compose &> /dev/null; then
    echo "Error: Docker Compose is not installed"
    exit 1
fi

# Navigate to repos directory
cd "$(dirname "$0")/.."

# Create .env if not exists
if [ ! -f .env ]; then
    echo "Creating .env file..."
    cat > .env << EOF
# Database
POSTGRES_USER=qaspa
POSTGRES_PASSWORD=qaspa
POSTGRES_DB=qaspa

# API
LOG_LEVEL=debug
CORS_ALLOWED_ORIGINS=http://localhost:3000

# Network
NETWORK=testnet

# Features
ENABLE_STEALTH_INDEXING=true
EMIT_STEALTH_STATS=true
EOF
fi

# Pull/Build images
echo "Building images..."
docker compose build

# Start services
echo "Starting services..."
docker compose up -d

# Wait for postgres
echo "Waiting for PostgreSQL..."
until docker compose exec -T postgres pg_isready -U qaspa 2>/dev/null; do
    echo "  PostgreSQL not ready yet..."
    sleep 2
done
echo "PostgreSQL is ready!"

# Wait for qaspad
echo "Waiting for qaspad to start..."
echo "(Initial sync may take a while)"
sleep 10

# Health check
echo ""
echo "=== Services Status ==="
docker compose ps

echo ""
echo "=== Access Points ==="
echo "Explorer:      http://localhost:3000"
echo "REST API:      http://localhost:8080"
echo "Socket Server: http://localhost:8081"
echo "Adminer:       http://localhost:8888 (run 'make tools' first)"
echo ""
echo "Done! Happy developing!"

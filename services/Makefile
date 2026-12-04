.PHONY: up down logs restart clean build

# Start all services
up:
	docker compose up -d

# Start with build
up-build:
	docker compose up -d --build

# Stop all services
down:
	docker compose down

# View logs
logs:
	docker compose logs -f

logs-api:
	docker compose logs -f rest-api

logs-filler:
	docker compose logs -f db-filler

logs-socket:
	docker compose logs -f socket-server

logs-explorer:
	docker compose logs -f explorer

logs-node:
	docker compose logs -f qaspad

# Restart specific service
restart-api:
	docker compose restart rest-api

restart-filler:
	docker compose restart db-filler

restart-socket:
	docker compose restart socket-server

restart-explorer:
	docker compose restart explorer

restart-node:
	docker compose restart qaspad

# Clean volumes
clean:
	docker compose down -v
	docker volume rm qaspa_postgres_data qaspa_qaspad_data 2>/dev/null || true

# Build images
build:
	docker compose build

build-api:
	docker compose build rest-api

build-filler:
	docker compose build db-filler

build-socket:
	docker compose build socket-server

build-explorer:
	docker compose build explorer

# Database
db-shell:
	docker compose exec postgres psql -U qaspa -d qaspa

db-migrate:
	docker compose exec rest-api /app/api migrate

# Status
status:
	docker compose ps

# Health check
health:
	@echo "=== REST API ==="
	@curl -s http://localhost:8080/ping || echo "REST API not responding"
	@echo ""
	@echo "=== Socket Server ==="
	@curl -s http://localhost:8081/health || echo "Socket server not responding"
	@echo ""
	@echo "=== Explorer ==="
	@curl -s -o /dev/null -w "HTTP %{http_code}\n" http://localhost:3000 || echo "Explorer not responding"

# Tools profile (Adminer)
tools:
	docker compose --profile tools up -d adminer

# Development helpers
dev-api:
	cd api && go run ./cmd/api

dev-socket:
	cd socket && python main.py

dev-explorer:
	cd explorer && npm run dev

# Initialize development environment
init:
	./scripts/init-dev.sh

# Reset database
reset-db:
	./scripts/reset-db.sh

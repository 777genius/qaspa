.PHONY: build start stop logs shell test lint clean

COMPOSE_FILE=docker/docker-compose.devnet.yml
PROJECT_NAME=qaspa-pool

# Build images
build:
	docker compose -f $(COMPOSE_FILE) build

# Start all services
start:
	docker compose -f $(COMPOSE_FILE) up -d

# Start with logs
start-logs:
	docker compose -f $(COMPOSE_FILE) up

# Stop all services
stop:
	docker compose -f $(COMPOSE_FILE) down

# View logs
logs:
	docker compose -f $(COMPOSE_FILE) logs -f pool-app

logs-all:
	docker compose -f $(COMPOSE_FILE) logs -f

# Shell into pool-app
shell:
	docker compose -f $(COMPOSE_FILE) exec pool-app sh

# Database shell
db-shell:
	docker compose -f $(COMPOSE_FILE) exec pool-db psql -U qaspa_pool

# Redis CLI
redis-cli:
	docker compose -f $(COMPOSE_FILE) exec redis redis-cli

# Run tests
test:
	npm test

# Type check
type-check:
	npm run type-check

# Lint code
lint:
	npm run lint

# Format code
format:
	npm run format

# Build locally (without Docker)
build-local:
	npm run build

# Clean up
clean:
	docker compose -f $(COMPOSE_FILE) down -v
	rm -rf logs/*
	rm -rf dist

# Full clean (including node_modules)
clean-all: clean
	rm -rf node_modules

# Status
status:
	docker compose -f $(COMPOSE_FILE) ps
	@echo ""
	@echo "=== Pool App Health ==="
	@curl -s http://localhost:9300/health 2>/dev/null | head -20 || echo "Not available"

# Test connection to miner
test-miner:
	@echo "Connecting to stratum..."
	@echo '{"id":1,"method":"mining.subscribe","params":[]}' | nc -q1 localhost 3333

# Verify project setup
verify:
	npm run type-check && npm run lint
	@echo ""
	@echo "=== Verification passed ==="

# Development mode (local, no Docker)
dev:
	npm run dev

# Install dependencies
install:
	npm ci

# Update dependencies
update:
	npm update
	npm audit fix

.PHONY: up down test test-only logs logs-filler logs-api clean install testnet-up testnet-down

COMPOSE_FILE = docker-compose.e2e.yml
TESTNET_DIR = ../../../testnet

# Install Python dependencies
install:
	pip install -r requirements.txt

# Start testnet only (if not already running)
testnet-up:
	@echo "Building the miner-agent image required by the testnet controller..."
	cd $(TESTNET_DIR) && make build-miner
	@echo "Starting the devnet nodes, database and controller..."
	cd $(TESTNET_DIR) && make up
	@set -eu; \
	api="http://localhost:8081/api/v1"; \
	ready=0; \
	for attempt in $(seq 1 90); do \
		if curl --fail --silent "$api/nodes" | jq -e 'any(.[]; .name == "seed")' >/dev/null 2>&1; then ready=1; break; fi; \
		sleep 2; \
	done; \
	if [ "$ready" -ne 1 ]; then echo "Controller/seed node did not become ready"; curl --fail --silent "$api/nodes" || true; exit 1; fi; \
	seed_id=$(curl --fail --silent "$api/nodes" | jq -er '.[] | select(.name == "seed") | .id'); \
	for index in 1 2 3; do \
		curl --fail --silent --show-error -X POST "$api/miners" \
			-H "Content-Type: application/json" \
			-d "{\"target_node\": \"$seed_id\", \"payout_address\": \"kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6cqmuuq4\", \"threads\": 2}" \
			| jq -e '.id and .name' >/dev/null; \
		done; \
	miners_ready=0; \
	for attempt in $(seq 1 30); do \
		if curl --fail --silent "$api/miners" | jq -e 'length >= 3' >/dev/null 2>&1; then miners_ready=1; break; fi; \
		sleep 2; \
	done; \
	if [ "$miners_ready" -ne 1 ]; then echo "Expected three miners to be registered"; curl --fail --silent "$api/miners" || true; exit 1; fi; \
	echo "Devnet controller, seed node and three miner agents are registered."

# Stop testnet and remove dynamically-created miner containers
testnet-down:
	@docker ps -aq --filter "label=qaspa.role=miner" | xargs -r docker rm -f
	cd $(TESTNET_DIR) && make down

# Start E2E services (assumes testnet is already running)
up:
	@echo "Checking if testnet is running..."
	@docker ps | grep -q qaspa_seed || (echo "Testnet not running. Start with: make testnet-up" && exit 1)
	@echo "Starting E2E services (db-filler, rest-api)..."
	docker compose -f $(COMPOSE_FILE) up -d --build --wait --wait-timeout 60
	@echo "No fixture seeding is performed; tests consume live indexed devnet data."
	@echo "E2E services started. The pytest suite verifies indexed block availability before exercising endpoints."
	@echo "REST API: http://localhost:8080"
	@echo "Testnet Controller: http://localhost:8081"

# Stop E2E services only
down:
	docker compose -f $(COMPOSE_FILE) down -v

# Run full test cycle (assumes testnet is running)
test: up
	pytest -v --tb=short tests/ || ($(MAKE) down && exit 1)
	$(MAKE) down

# Run tests only (assumes environment is already up)
test-only:
	pytest -v --tb=short tests/

# Run specific test file
test-file:
	pytest -v --tb=short tests/$(FILE)

# Run tests with markers
test-e2e:
	pytest -v --tb=short -m e2e tests/

test-slow:
	pytest -v --tb=short -m slow tests/

# Show logs
logs:
	docker compose -f $(COMPOSE_FILE) logs -f

logs-filler:
	docker compose -f $(COMPOSE_FILE) logs -f db-filler

logs-api:
	docker compose -f $(COMPOSE_FILE) logs -f rest-api

# Stop E2E services
clean:
	docker compose -f $(COMPOSE_FILE) down -v --remove-orphans

# Full cleanup including testnet
clean-all: clean
	cd $(TESTNET_DIR) && make clean-all

# Check service status
status:
	@echo "E2E services:"
	docker compose -f $(COMPOSE_FILE) ps
	@echo ""
	@echo "Testnet services:"
	docker ps --format "table {{.Names}}\t{{.Status}}" | grep qaspa

# Health check
health:
	@echo "Checking REST API..."
	@curl -s http://localhost:8080/ping && echo "" || echo "REST API not responding"
	@echo "Checking Testnet Controller..."
	@curl -s http://localhost:8081/health || echo "Controller not responding"


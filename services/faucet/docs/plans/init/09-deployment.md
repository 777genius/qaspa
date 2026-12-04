# Итерация 9: Deployment

## Цель

Подготовить проект к production:
- Dockerfile
- Docker Compose для локальной разработки
- Production конфигурация
- CI/CD (GitHub Actions)
- Документация

## Результат

- Production-ready Docker image
- Автоматизированные сборки
- Готовность к деплою

---

## Шаги

### 9.1 Создать Dockerfile

**Файл:** `Dockerfile`

```dockerfile
# Build stage
FROM rust:1.84-slim AS builder

WORKDIR /app

# Install dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    protobuf-compiler \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace files
COPY . .

# Build release binary
RUN cargo build --release -p qaspa-faucet

# Runtime stage
FROM debian:bookworm-slim

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy binary from builder
COPY --from=builder /app/target/release/qaspa-faucet /app/qaspa-faucet

# Copy config
COPY --from=builder /app/services/faucet/config /app/config

# Create non-root user
RUN useradd -r -s /bin/false faucet
USER faucet

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

# Run
ENTRYPOINT ["/app/qaspa-faucet"]
```

---

### 9.2 Создать Docker Compose для разработки

**Файл:** `docker-compose.yml`

```yaml
version: '3.8'

services:
  faucet:
    build:
      context: .
      dockerfile: Dockerfile
    ports:
      - "8080:8080"
    environment:
      - RUST_LOG=info
      - FAUCET__SERVER__HOST=0.0.0.0
      - FAUCET__SERVER__PORT=8080
      - FAUCET__DATABASE__URL=postgres://faucet:faucet@postgres:5432/faucet
      - FAUCET__REDIS__URL=redis://redis:6379
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - faucet-network

  postgres:
    image: postgres:16-alpine
    environment:
      - POSTGRES_USER=faucet
      - POSTGRES_PASSWORD=faucet
      - POSTGRES_DB=faucet
    volumes:
      - postgres-data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U faucet -d faucet"]
      interval: 5s
      timeout: 5s
      retries: 5
    networks:
      - faucet-network

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis-data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5
    networks:
      - faucet-network

volumes:
  postgres-data:
  redis-data:

networks:
  faucet-network:
    driver: bridge
```

---

### 9.3 Создать Production Config

**Файл:** `config/production.toml`

```toml
[server]
host = "0.0.0.0"
port = 8080

[database]
# Override via environment: FAUCET__DATABASE__URL
url = "postgres://faucet:faucet@localhost:5432/faucet"
max_connections = 20

[redis]
# Override via environment: FAUCET__REDIS__URL
url = "redis://localhost:6379"
max_connections = 20

[captcha]
enabled = true
# Override via environment: FAUCET__CAPTCHA__TURNSTILE_SECRET
turnstile_secret = ""
turnstile_site_key = ""

[rate_limit]
requests_per_second = 1
burst_size = 3

# Production networks
[networks.mainnet]
enabled = false
network_id = "mainnet"
rpc_url = "wss://api.qaspa.org"
faucet_address = ""
private_key = ""
payout_amount = 100000000
daily_limit_per_ip = 3
daily_limit_per_address = 1

[networks.testnet]
enabled = true
network_id = "testnet-10"
rpc_url = "wss://testnet.qaspa.org"
faucet_address = ""
private_key = ""
payout_amount = 1000000000
daily_limit_per_ip = 10
daily_limit_per_address = 5
```

---

### 9.4 Создать GitHub Actions

**Файл:** `.github/workflows/ci.yml`

```yaml
name: CI

on:
  push:
    branches: [main, master, develop]
  pull_request:
    branches: [main, master, develop]

env:
  CARGO_TERM_COLOR: always
  RUST_BACKTRACE: 1

jobs:
  check:
    name: Check
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable

      - name: Cache cargo
        uses: Swatinem/rust-cache@v2

      - name: Check
        run: cargo check --all-features

  fmt:
    name: Format
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable
        with:
          components: rustfmt

      - name: Format check
        run: cargo fmt --all -- --check

  clippy:
    name: Clippy
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable
        with:
          components: clippy

      - name: Cache cargo
        uses: Swatinem/rust-cache@v2

      - name: Clippy
        run: cargo clippy --all-features -- -D warnings

  test:
    name: Test
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: faucet
          POSTGRES_PASSWORD: faucet
          POSTGRES_DB: faucet
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable

      - name: Cache cargo
        uses: Swatinem/rust-cache@v2

      - name: Run tests
        env:
          DATABASE_URL: postgres://faucet:faucet@localhost:5432/faucet
          REDIS_URL: redis://localhost:6379
        run: cargo test --all-features

  build:
    name: Build Docker
    runs-on: ubuntu-latest
    needs: [check, fmt, clippy, test]
    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Build Docker image
        uses: docker/build-push-action@v5
        with:
          context: .
          push: false
          tags: qaspa-faucet:latest
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

**Файл:** `.github/workflows/release.yml`

```yaml
name: Release

on:
  push:
    tags:
      - 'v*'

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  release:
    name: Build and Push Docker Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to Container Registry
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=sha

      - name: Build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

---

### 9.5 Создать .dockerignore

**Файл:** `.dockerignore`

```
target/
.git/
.gitignore
*.md
!README.md
Dockerfile
docker-compose*.yml
.github/
.vscode/
.idea/
*.log
.env*
!.env.example
```

---

### 9.6 Создать .env.example

**Файл:** `.env.example`

```bash
# Server
FAUCET__SERVER__HOST=0.0.0.0
FAUCET__SERVER__PORT=8080

# Database
FAUCET__DATABASE__URL=postgres://faucet:faucet@localhost:5432/faucet
FAUCET__DATABASE__MAX_CONNECTIONS=10

# Redis
FAUCET__REDIS__URL=redis://localhost:6379
FAUCET__REDIS__MAX_CONNECTIONS=10

# Captcha (Cloudflare Turnstile)
FAUCET__CAPTCHA__ENABLED=true
FAUCET__CAPTCHA__TURNSTILE_SECRET=your_secret_here
FAUCET__CAPTCHA__TURNSTILE_SITE_KEY=your_site_key_here

# Network: Devnet
FAUCET__NETWORKS__DEVNET__ENABLED=true
FAUCET__NETWORKS__DEVNET__RPC_URL=ws://localhost:16210
FAUCET__NETWORKS__DEVNET__FAUCET_ADDRESS=kaspadev:qqq...
FAUCET__NETWORKS__DEVNET__PRIVATE_KEY=your_private_key_hex
FAUCET__NETWORKS__DEVNET__PAYOUT_AMOUNT=1000000000000

# Network: Testnet
FAUCET__NETWORKS__TESTNET__ENABLED=false
FAUCET__NETWORKS__TESTNET__RPC_URL=wss://testnet.qaspa.org
FAUCET__NETWORKS__TESTNET__FAUCET_ADDRESS=kaspatest:qqq...
FAUCET__NETWORKS__TESTNET__PRIVATE_KEY=your_private_key_hex
FAUCET__NETWORKS__TESTNET__PAYOUT_AMOUNT=100000000000

# Logging
RUST_LOG=info
```

---

### 9.7 Создать README

**Файл:** `README.md`

```markdown
# Qaspa Faucet API

Production-ready Faucet API for Qaspa Network.

## Features

- Multi-network support (mainnet, testnet, devnet)
- Rate limiting (per IP and per address)
- Cloudflare Turnstile CAPTCHA
- PostgreSQL for persistence
- Redis for caching and rate limiting
- Prometheus metrics
- Domain Events (Redis Pub/Sub)

## Quick Start

### Prerequisites

- Rust 1.84+
- Docker & Docker Compose
- PostgreSQL 16+
- Redis 7+

### Development

```bash
# Start dependencies
docker-compose up -d postgres redis

# Run migrations
cargo run -p migration -- up

# Start server
cargo run

# Test
curl http://localhost:8080/health
```

### Docker

```bash
# Build and run
docker-compose up -d

# Check logs
docker-compose logs -f faucet
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/{network}/claim` | Request funds |
| GET | `/api/v1/{network}/status` | Get faucet status |
| GET | `/api/v1/{network}/claim/{address}/history` | Get claim history |
| GET | `/health` | Health check |
| GET | `/ready` | Readiness check |
| GET | `/metrics` | Prometheus metrics |

## Configuration

Configuration is loaded from:
1. `config/default.toml`
2. `config/local.toml` (optional)
3. Environment variables (prefix: `FAUCET__`)

See `.env.example` for available options.

## Architecture

- **Clean Architecture** with DDD
- **Feature-Based** organization (Vertical Slices)
- **CQRS** (Commands/Queries)
- **Hexagonal** (Ports & Adapters)
- **DI** via Shaku

## License

MIT
```

---

## Запуск

```bash
# Локальная разработка
docker-compose up -d postgres redis
cargo run

# Docker (production-like)
docker-compose up -d

# Проверка
curl http://localhost:8080/health
curl http://localhost:8080/api/v1/devnet/status
```

---

## Checklist

- [ ] Dockerfile создан (multi-stage build)
- [ ] docker-compose.yml для разработки
- [ ] Production config создан
- [ ] GitHub Actions CI создан
- [ ] GitHub Actions Release создан
- [ ] .dockerignore создан
- [ ] .env.example создан
- [ ] README.md создан
- [ ] Docker image собирается
- [ ] `docker-compose up` работает

---

## Проект готов!

Все итерации завершены. Проект готов к:
1. Локальной разработке
2. Тестированию
3. CI/CD
4. Production деплою

### Следующие шаги (опционально)

1. **Frontend (Flutter)** — отдельный проект
2. **Monitoring** — Grafana dashboards
3. **Alerts** — Prometheus alerting rules
4. **Backup** — PostgreSQL backup strategy
5. **Security audit** — перед production

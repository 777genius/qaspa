# Iteration 6: Docker & DevNet

## Цель
Контейнеризировать пул и настроить интеграцию с существующей Qaspa devnet инфраструктурой.

## Scope
- Dockerfile для pool-app
- Docker Compose конфигурация
- Интеграция с testnet compose
- Prometheus/VictoriaMetrics мониторинг
- Nginx reverse proxy (опционально)

## Prerequisites
- [x] Iteration 0-5 завершены
- [x] Docker и docker-compose установлены
- [ ] Qaspa devnet запущен (testnet/compose)

---

## Задачи

### 6.1 Dockerfile для Pool App
**Acceptance Criteria**: Docker образ собирается и запускается

**Файл**: `docker/Dockerfile`

```dockerfile
# Build stage
FROM oven/bun:1.0.31-alpine AS builder

WORKDIR /app

# Copy dependency files
COPY package.json bun.lockb ./

# Install dependencies
RUN bun install --frozen-lockfile --production

# Copy WASM SDK
COPY wasm/ ./wasm/

# Copy source code
COPY src/ ./src/
COPY tsconfig.json ./

# Build (optional, Bun can run TypeScript directly)
# RUN bun build src/index.ts --outdir ./dist --target bun

# Production stage
FROM oven/bun:1.0.31-alpine

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache tini

# Copy from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/wasm ./wasm
COPY --from=builder /app/src ./src
COPY --from=builder /app/package.json ./
COPY --from=builder /app/tsconfig.json ./

# Create non-root user
RUN addgroup -g 1001 -S pool && \
    adduser -u 1001 -S pool -G pool

# Create logs directory
RUN mkdir -p logs && chown pool:pool logs

USER pool

# Expose ports
EXPOSE 3333 3334 3335 9300

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:9300/health || exit 1

# Use tini as init
ENTRYPOINT ["/sbin/tini", "--"]

CMD ["bun", "run", "src/index.ts"]
```

---

### 6.2 Dockerfile для Payment Service
**Acceptance Criteria**: Отдельный сервис для выплат

**Файл**: `docker/Dockerfile.payment`

```dockerfile
FROM oven/bun:1.0.31-alpine

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache tini

# Copy application files
COPY package.json bun.lockb ./
RUN bun install --frozen-lockfile --production

COPY wasm/ ./wasm/
COPY src/ ./src/
COPY tsconfig.json ./

# Create non-root user
RUN addgroup -g 1001 -S pool && \
    adduser -u 1001 -S pool -G pool

# Wallet directory
RUN mkdir -p /app/wallet && chown pool:pool /app/wallet

USER pool

ENTRYPOINT ["/sbin/tini", "--"]

CMD ["bun", "run", "src/services/payment.ts"]
```

---

### 6.3 Init SQL для PostgreSQL
**Acceptance Criteria**: База данных инициализируется со всеми таблицами

**Файл**: `init.sql`

```sql
-- Qaspa Pool Database Schema
-- Version: 1.0.0

-- Miners balance tracking
CREATE TABLE IF NOT EXISTS miners_balance (
  miner_id VARCHAR(255) PRIMARY KEY,
  worker_name VARCHAR(255),
  balance BIGINT DEFAULT 0,
  total_paid BIGINT DEFAULT 0,
  is_stealth BOOLEAN DEFAULT FALSE,
  stealth_scan_pubkey BYTEA,
  stealth_spend_pubkey BYTEA,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_miners_balance_stealth ON miners_balance(is_stealth) WHERE is_stealth = TRUE;
CREATE INDEX idx_miners_balance_balance ON miners_balance(balance) WHERE balance > 0;

-- Shares submitted by miners
CREATE TABLE IF NOT EXISTS shares (
  id SERIAL PRIMARY KEY,
  miner_id VARCHAR(255) NOT NULL,
  worker_name VARCHAR(255),
  job_id VARCHAR(64) NOT NULL,
  nonce VARCHAR(32) NOT NULL,
  difficulty BIGINT NOT NULL,
  is_block BOOLEAN DEFAULT FALSE,
  block_hash VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_shares_miner ON shares(miner_id);
CREATE INDEX idx_shares_created ON shares(created_at);
CREATE INDEX idx_shares_is_block ON shares(is_block) WHERE is_block = TRUE;

-- Blocks found by pool
CREATE TABLE IF NOT EXISTS blocks (
  id SERIAL PRIMARY KEY,
  block_hash VARCHAR(255) UNIQUE NOT NULL,
  miner_id VARCHAR(255) NOT NULL,
  worker_name VARCHAR(255),
  daa_score BIGINT NOT NULL,
  reward BIGINT NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING',
  confirmed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_blocks_status ON blocks(status);
CREATE INDEX idx_blocks_miner ON blocks(miner_id);

-- Stealth payouts tracking
CREATE TABLE IF NOT EXISTS stealth_payouts (
  id SERIAL PRIMARY KEY,
  miner_id VARCHAR(255) NOT NULL,
  worker_name VARCHAR(255),
  amount BIGINT NOT NULL,
  ephemeral_pubkey BYTEA NOT NULL,
  view_tag SMALLINT NOT NULL,
  destination_pubkey BYTEA NOT NULL,
  transaction_id VARCHAR(255),
  output_index INTEGER,
  block_hash VARCHAR(255),
  block_daa_score BIGINT,
  status VARCHAR(20) DEFAULT 'PENDING',
  error_message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP,
  CONSTRAINT stealth_payouts_status_check CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED'))
);

CREATE INDEX idx_stealth_payouts_miner ON stealth_payouts(miner_id);
CREATE INDEX idx_stealth_payouts_status ON stealth_payouts(status);
CREATE INDEX idx_stealth_payouts_tx ON stealth_payouts(transaction_id);

-- Regular payouts (non-stealth)
CREATE TABLE IF NOT EXISTS regular_payouts (
  id SERIAL PRIMARY KEY,
  miner_id VARCHAR(255) NOT NULL,
  worker_name VARCHAR(255),
  address VARCHAR(255) NOT NULL,
  amount BIGINT NOT NULL,
  transaction_id VARCHAR(255),
  status VARCHAR(20) DEFAULT 'PENDING',
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP,
  CONSTRAINT regular_payouts_status_check CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED'))
);

CREATE INDEX idx_regular_payouts_miner ON regular_payouts(miner_id);
CREATE INDEX idx_regular_payouts_status ON regular_payouts(status);

-- Pool statistics (hourly snapshots)
CREATE TABLE IF NOT EXISTS pool_stats (
  id SERIAL PRIMARY KEY,
  timestamp TIMESTAMP NOT NULL,
  total_hashrate BIGINT DEFAULT 0,
  active_miners INTEGER DEFAULT 0,
  shares_count BIGINT DEFAULT 0,
  blocks_found INTEGER DEFAULT 0
);

CREATE INDEX idx_pool_stats_timestamp ON pool_stats(timestamp);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for miners_balance
CREATE TRIGGER update_miners_balance_updated_at
  BEFORE UPDATE ON miners_balance
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

---

### 6.4 Docker Compose для DevNet
**Acceptance Criteria**: Полный стек запускается одной командой

**Файл**: `docker/docker-compose.devnet.yml`

```yaml
version: "3.9"

networks:
  qaspa_pool_net:
    name: qaspa_pool_net
    driver: bridge
    ipam:
      config:
        - subnet: 172.30.0.0/16

  # External network for Qaspa testnet
  qaspa_testnet_net:
    external: true
    name: qaspa_testnet_net

volumes:
  pool_db_data:
  redis_data:
  victoria_data:

x-logging: &default-logging
  driver: json-file
  options:
    max-size: "10m"
    max-file: "3"

services:
  # PostgreSQL Database
  pool-db:
    image: postgres:16-alpine
    container_name: qaspa_pool_db
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.5
    volumes:
      - pool_db_data:/var/lib/postgresql/data
      - ../init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    environment:
      POSTGRES_USER: qaspa_pool
      POSTGRES_PASSWORD: ${DB_PASSWORD:-pool_secret}
      POSTGRES_DB: qaspa_pool
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U qaspa_pool"]
      interval: 5s
      timeout: 5s
      retries: 10
    logging: *default-logging
    restart: unless-stopped

  # Redis Cache
  redis:
    image: redis:7-alpine
    container_name: qaspa_pool_redis
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.6
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
    logging: *default-logging
    restart: unless-stopped

  # Main Pool Application
  pool-app:
    build:
      context: ..
      dockerfile: docker/Dockerfile
    image: qaspa/pool:${VERSION:-latest}
    container_name: qaspa_pool_app
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.10
      qaspa_testnet_net:
        # Connect to testnet to access kaspad
    ports:
      - "3333:3333"   # VarDiff Stratum
      - "3334:3334"   # Static 512
      - "3335:3335"   # Static 2048
      - "9300:9300"   # Metrics/Health
    volumes:
      - ../config:/app/config:ro
      - ../logs:/app/logs
    environment:
      NODE_ENV: ${NODE_ENV:-development}
      LOG_LEVEL: ${LOG_LEVEL:-info}

      # Network (IP адреса testnet - проверить в testnet/compose/docker-compose.devnet.yml)
      NETWORK_ID: devnet
      # ВАЖНО: IP kaspad ноды может отличаться! Проверить фактический IP:
      # docker inspect qaspa_kaspad | grep IPAddress
      QASPA_GRPC_URL: ${QASPA_GRPC_URL:-grpc://172.28.0.10:16210}
      QASPA_WRPC_URL: ${QASPA_WRPC_URL:-ws://172.28.0.10:17210}

      # Database
      DATABASE_URL: postgres://qaspa_pool:${DB_PASSWORD:-pool_secret}@172.30.0.5:5432/qaspa_pool

      # Redis
      REDIS_URL: redis://172.30.0.6:6379

      # Pool
      POOL_ADDRESS: ${POOL_ADDRESS:-qdev:qr...}
      POOL_FEE_PERCENT: ${POOL_FEE_PERCENT:-1.0}
      POOL_EXTRA_DATA: qaspa-pool

      # Stratum
      STRATUM_PORT: 3333
      STRATUM_INITIAL_DIFFICULTY: ${STRATUM_INITIAL_DIFFICULTY:-512}
      STRATUM_SHARES_PER_MIN: ${STRATUM_SHARES_PER_MIN:-10}

      # Stealth
      STEALTH_PAYOUTS_ENABLED: ${STEALTH_PAYOUTS_ENABLED:-true}

    depends_on:
      pool-db:
        condition: service_healthy
      redis:
        condition: service_healthy
    logging: *default-logging
    restart: unless-stopped

  # Payment Processor
  pool-payment:
    build:
      context: ..
      dockerfile: docker/Dockerfile.payment
    image: qaspa/pool-payment:${VERSION:-latest}
    container_name: qaspa_pool_payment
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.11
      qaspa_testnet_net:
    volumes:
      - ../config:/app/config:ro
      - ../wallet:/app/wallet:ro
    environment:
      NODE_ENV: ${NODE_ENV:-development}
      DATABASE_URL: postgres://qaspa_pool:${DB_PASSWORD:-pool_secret}@172.30.0.5:5432/qaspa_pool
      REDIS_URL: redis://172.30.0.6:6379
      QASPA_WRPC_URL: ws://172.28.0.10:17210
      STEALTH_PAYOUTS_ENABLED: ${STEALTH_PAYOUTS_ENABLED:-true}
      PAYOUT_INTERVAL_MS: ${PAYOUT_INTERVAL_MS:-3600000}
      MIN_PAYOUT_AMOUNT: ${MIN_PAYOUT_AMOUNT:-100000000}
    depends_on:
      - pool-app
      - pool-db
    logging: *default-logging
    restart: unless-stopped

  # VictoriaMetrics for monitoring
  victoria-metrics:
    image: victoriametrics/victoria-metrics:v1.93.4
    container_name: qaspa_pool_victoria
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.20
    ports:
      - "8428:8428"
    volumes:
      - victoria_data:/victoria-metrics-data
    command:
      - "-retentionPeriod=90d"
      - "-selfScrapeInterval=10s"
    logging: *default-logging
    restart: unless-stopped

  # vmagent for scraping metrics
  vmagent:
    image: victoriametrics/vmagent:v1.93.4
    container_name: qaspa_pool_vmagent
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.21
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
    command:
      - "-promscrape.config=/etc/prometheus/prometheus.yml"
      - "-remoteWrite.url=http://172.30.0.20:8428/api/v1/write"
    depends_on:
      - victoria-metrics
      - pool-app
    logging: *default-logging
    restart: unless-stopped
```

---

### 6.4 Prometheus конфигурация
**Acceptance Criteria**: Метрики собираются

**Файл**: `docker/prometheus.yml`

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'qaspa-pool'
    static_configs:
      - targets: ['172.30.0.10:9300']
    metrics_path: /metrics
    scheme: http

  - job_name: 'victoria-metrics'
    static_configs:
      - targets: ['172.30.0.20:8428']
```

---

### 6.5 Prometheus метрики в приложении
**Acceptance Criteria**: Метрики экспортируются

**Файл**: `src/monitoring/metrics.ts`

```typescript
import { Registry, Counter, Gauge, Histogram, collectDefaultMetrics } from 'prom-client';

export const registry = new Registry();

// Collect default metrics (CPU, memory, etc.)
collectDefaultMetrics({ register: registry });

// Custom metrics
export const metrics = {
  // Stratum metrics
  stratumConnections: new Gauge({
    name: 'qaspa_pool_stratum_connections',
    help: 'Number of active stratum connections',
    labelNames: ['status'] as const,
    registers: [registry],
  }),

  stratumSharesTotal: new Counter({
    name: 'qaspa_pool_shares_total',
    help: 'Total shares submitted',
    labelNames: ['result'] as const,
    registers: [registry],
  }),

  stratumBlocksFound: new Counter({
    name: 'qaspa_pool_blocks_found_total',
    help: 'Total blocks found',
    registers: [registry],
  }),

  estimatedHashrate: new Gauge({
    name: 'qaspa_pool_hashrate_estimated',
    help: 'Estimated pool hashrate',
    registers: [registry],
  }),

  // Template metrics
  templateFetchDuration: new Histogram({
    name: 'qaspa_pool_template_fetch_seconds',
    help: 'Time to fetch block template',
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
    registers: [registry],
  }),

  templateTxCount: new Gauge({
    name: 'qaspa_pool_template_tx_count',
    help: 'Number of transactions in current template',
    registers: [registry],
  }),

  // Payment metrics
  payoutsPending: new Gauge({
    name: 'qaspa_pool_payouts_pending',
    help: 'Number of pending payouts',
    labelNames: ['type'] as const,
    registers: [registry],
  }),

  payoutsTotal: new Counter({
    name: 'qaspa_pool_payouts_total',
    help: 'Total payouts processed',
    labelNames: ['type', 'status'] as const,
    registers: [registry],
  }),

  // Node metrics
  nodeConnected: new Gauge({
    name: 'qaspa_pool_node_connected',
    help: 'Is connected to Qaspa node (1=yes, 0=no)',
    registers: [registry],
  }),

  nodeDaaScore: new Gauge({
    name: 'qaspa_pool_node_daa_score',
    help: 'Current DAA score from node',
    registers: [registry],
  }),
};
```

---

### 6.6 Grafana Dashboard
**Acceptance Criteria**: Визуализация метрик пула

**Файл**: `docker/grafana/provisioning/dashboards/qaspa-pool.json`

```json
{
  "annotations": {
    "list": []
  },
  "editable": true,
  "fiscalYearStartMonth": 0,
  "graphTooltip": 1,
  "id": null,
  "links": [],
  "liveNow": false,
  "panels": [
    {
      "title": "Active Miners",
      "type": "stat",
      "gridPos": { "h": 4, "w": 4, "x": 0, "y": 0 },
      "targets": [{
        "expr": "qaspa_pool_stratum_connections{status=\"authorized\"}"
      }]
    },
    {
      "title": "Pool Hashrate",
      "type": "stat",
      "gridPos": { "h": 4, "w": 4, "x": 4, "y": 0 },
      "targets": [{
        "expr": "qaspa_pool_hashrate_estimated"
      }],
      "fieldConfig": {
        "defaults": {
          "unit": "hash"
        }
      }
    },
    {
      "title": "Blocks Found (24h)",
      "type": "stat",
      "gridPos": { "h": 4, "w": 4, "x": 8, "y": 0 },
      "targets": [{
        "expr": "increase(qaspa_pool_blocks_found_total[24h])"
      }]
    },
    {
      "title": "Shares Rate",
      "type": "timeseries",
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 4 },
      "targets": [
        {
          "expr": "rate(qaspa_pool_shares_total{result=\"accepted\"}[5m])",
          "legendFormat": "Accepted"
        },
        {
          "expr": "rate(qaspa_pool_shares_total{result=\"rejected\"}[5m])",
          "legendFormat": "Rejected"
        }
      ]
    },
    {
      "title": "Template Fetch Latency",
      "type": "timeseries",
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 4 },
      "targets": [{
        "expr": "histogram_quantile(0.95, rate(qaspa_pool_template_fetch_seconds_bucket[5m]))",
        "legendFormat": "p95"
      }],
      "fieldConfig": {
        "defaults": {
          "unit": "s"
        }
      }
    },
    {
      "title": "Node Connection",
      "type": "stat",
      "gridPos": { "h": 4, "w": 4, "x": 12, "y": 0 },
      "targets": [{
        "expr": "qaspa_pool_node_connected"
      }],
      "fieldConfig": {
        "defaults": {
          "mappings": [
            { "options": { "0": { "text": "Disconnected", "color": "red" } }, "type": "value" },
            { "options": { "1": { "text": "Connected", "color": "green" } }, "type": "value" }
          ]
        }
      }
    },
    {
      "title": "DAA Score",
      "type": "stat",
      "gridPos": { "h": 4, "w": 4, "x": 16, "y": 0 },
      "targets": [{
        "expr": "qaspa_pool_node_daa_score"
      }]
    },
    {
      "title": "Pending Payouts",
      "type": "stat",
      "gridPos": { "h": 4, "w": 4, "x": 20, "y": 0 },
      "targets": [{
        "expr": "sum(qaspa_pool_payouts_pending)"
      }]
    }
  ],
  "schemaVersion": 38,
  "style": "dark",
  "tags": ["qaspa", "pool"],
  "templating": { "list": [] },
  "time": { "from": "now-1h", "to": "now" },
  "timepicker": {},
  "timezone": "browser",
  "title": "Qaspa Pool Dashboard",
  "uid": "qaspa-pool",
  "version": 1
}
```

**Файл**: `docker/grafana/provisioning/datasources/datasource.yml`

```yaml
apiVersion: 1
datasources:
  - name: VictoriaMetrics
    type: prometheus
    access: proxy
    url: http://172.30.0.20:8428
    isDefault: true
    editable: false
```

**Добавить в docker-compose.devnet.yml**:

```yaml
  grafana:
    image: grafana/grafana:10.2.3
    container_name: qaspa_pool_grafana
    networks:
      qaspa_pool_net:
        ipv4_address: 172.30.0.22
    ports:
      - "3000:3000"
    volumes:
      - ./grafana/provisioning:/etc/grafana/provisioning:ro
      - grafana_data:/var/lib/grafana
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD:-admin}
      GF_USERS_ALLOW_SIGN_UP: "false"
      GF_AUTH_ANONYMOUS_ENABLED: "true"
      GF_AUTH_ANONYMOUS_ORG_ROLE: Viewer
    depends_on:
      - victoria-metrics
    logging: *default-logging
    restart: unless-stopped
```

---

### 6.7 Real Health Checks
**Acceptance Criteria**: Полноценные проверки состояния

**Файл**: `src/monitoring/health.ts` (переписан)

```typescript
import express, { Router, Request, Response } from 'express';
import { registry } from './metrics';
import logger from '../utils/logger';

export interface HealthCheckResult {
  name: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  latencyMs: number;
  message?: string;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: HealthCheckResult[];
  uptime: number;
  version: string;
  timestamp: string;
}

type HealthChecker = () => Promise<HealthCheckResult>;

export class HealthMonitor {
  private checkers: Map<string, HealthChecker> = new Map();
  private startTime = Date.now();
  private version: string;

  constructor(version: string = '0.1.0') {
    this.version = version;
  }

  /**
   * Register a health check
   */
  register(name: string, checker: HealthChecker): void {
    this.checkers.set(name, checker);
  }

  /**
   * Run all health checks
   */
  async runChecks(): Promise<HealthStatus> {
    const results: HealthCheckResult[] = [];

    for (const [name, checker] of this.checkers) {
      const start = Date.now();
      try {
        const result = await Promise.race([
          checker(),
          new Promise<HealthCheckResult>((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), 5000)
          ),
        ]);
        results.push(result);
      } catch (error) {
        results.push({
          name,
          status: 'unhealthy',
          latencyMs: Date.now() - start,
          message: `Check failed: ${(error as Error).message}`,
        });
      }
    }

    const hasUnhealthy = results.some((r) => r.status === 'unhealthy');
    const hasDegraded = results.some((r) => r.status === 'degraded');

    return {
      status: hasUnhealthy ? 'unhealthy' : hasDegraded ? 'degraded' : 'healthy',
      checks: results,
      uptime: Date.now() - this.startTime,
      version: this.version,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Create express router with health endpoints
   */
  createRouter(): Router {
    const router = Router();

    // Full health check
    router.get('/health', async (_req: Request, res: Response) => {
      const health = await this.runChecks();
      const statusCode = health.status === 'healthy' ? 200 :
                         health.status === 'degraded' ? 200 : 503;
      res.status(statusCode).json(health);
    });

    // Kubernetes readiness probe
    router.get('/ready', async (_req: Request, res: Response) => {
      const health = await this.runChecks();
      if (health.status === 'unhealthy') {
        res.status(503).json({ ready: false, reason: health.checks.filter(c => c.status === 'unhealthy') });
      } else {
        res.status(200).json({ ready: true });
      }
    });

    // Kubernetes liveness probe (simple, no external deps)
    router.get('/live', (_req: Request, res: Response) => {
      res.status(200).json({
        alive: true,
        uptime: Date.now() - this.startTime,
      });
    });

    // Prometheus metrics
    router.get('/metrics', async (_req: Request, res: Response) => {
      try {
        res.set('Content-Type', registry.contentType);
        res.end(await registry.metrics());
      } catch (error) {
        logger.error({ error }, 'Failed to collect metrics');
        res.status(500).end();
      }
    });

    return router;
  }
}

/**
 * Create standard health checkers
 */
export function createDatabaseChecker(
  queryFn: (sql: string) => Promise<unknown[]>
): HealthChecker {
  return async () => {
    const start = Date.now();
    try {
      await queryFn('SELECT 1');
      return {
        name: 'database',
        status: 'healthy',
        latencyMs: Date.now() - start,
        message: 'PostgreSQL connected',
      };
    } catch (error) {
      return {
        name: 'database',
        status: 'unhealthy',
        latencyMs: Date.now() - start,
        message: (error as Error).message,
      };
    }
  };
}

export function createRedisChecker(
  pingFn: () => Promise<string>
): HealthChecker {
  return async () => {
    const start = Date.now();
    try {
      const result = await pingFn();
      return {
        name: 'redis',
        status: result === 'PONG' ? 'healthy' : 'degraded',
        latencyMs: Date.now() - start,
        message: 'Redis connected',
      };
    } catch (error) {
      return {
        name: 'redis',
        status: 'unhealthy',
        latencyMs: Date.now() - start,
        message: (error as Error).message,
      };
    }
  };
}

export function createNodeChecker(
  isReadyFn: () => Promise<boolean>
): HealthChecker {
  return async () => {
    const start = Date.now();
    try {
      const isSynced = await isReadyFn();
      return {
        name: 'node',
        status: isSynced ? 'healthy' : 'degraded',
        latencyMs: Date.now() - start,
        message: isSynced ? 'Node synced' : 'Node not synced',
      };
    } catch (error) {
      return {
        name: 'node',
        status: 'unhealthy',
        latencyMs: Date.now() - start,
        message: (error as Error).message,
      };
    }
  };
}
```

---

### 6.7 Makefile для управления
**Acceptance Criteria**: Удобные команды для разработки

**Файл**: `Makefile`

```makefile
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
	bun test

# Lint code
lint:
	bun run lint

# Format code
format:
	bun run format

# Build WASM SDK
wasm-build:
	cd /Users/belief/dev/projects/qaspa/wasm && ./build-node
	cp -r /Users/belief/dev/projects/qaspa/wasm/nodejs/kaspa wasm/

# Clean up
clean:
	docker compose -f $(COMPOSE_FILE) down -v
	rm -rf logs/*
	rm -rf node_modules

# Status
status:
	docker compose -f $(COMPOSE_FILE) ps
	@echo ""
	@echo "=== Pool App Metrics ==="
	@curl -s http://localhost:9300/health | jq . 2>/dev/null || echo "Not available"

# Test connection to miner
test-miner:
	@echo "Connecting to stratum..."
	@echo '{"id":1,"method":"mining.subscribe","params":[]}' | nc -q1 localhost 3333
```

---

### 6.8 Environment файлы
**Acceptance Criteria**: Конфигурация через env

**Файл**: `docker/.env.example`

```bash
# Environment
NODE_ENV=development
LOG_LEVEL=info
VERSION=latest

# Database
DB_PASSWORD=pool_secret

# Pool Configuration
POOL_ADDRESS=qdev:qr...
POOL_FEE_PERCENT=1.0

# Stratum
STRATUM_INITIAL_DIFFICULTY=512
STRATUM_SHARES_PER_MIN=10

# Features
STEALTH_PAYOUTS_ENABLED=true

# Payment
PAYOUT_INTERVAL_MS=3600000
MIN_PAYOUT_AMOUNT=100000000
```

---

## Definition of Done

- [ ] Dockerfile собирает образ
- [ ] docker compose up запускает все сервисы
- [ ] Pool подключается к kaspad в testnet
- [ ] PostgreSQL и Redis работают
- [ ] Prometheus метрики экспортируются
- [ ] Health check с реальными проверками компонентов
- [ ] Kubernetes probes (/ready, /live) работают
- [ ] Grafana dashboard показывает метрики пула
- [ ] Grafana доступен на http://localhost:3000
- [ ] Makefile команды работают
- [ ] Логи пишутся корректно

---

## Тестирование

```bash
# Убедиться что testnet запущен
cd /Users/belief/dev/projects/qaspa/testnet/compose
docker compose -f docker-compose.devnet.yml ps

# Собрать и запустить пул
cd /Users/belief/dev/projects/qaspa/services/pool
make build
make start

# Проверить статус
make status

# Проверить логи
make logs

# Проверить метрики
curl http://localhost:9300/metrics | grep qaspa_pool

# Проверить health
curl http://localhost:9300/health

# Тест stratum подключения
make test-miner
```

---

## Следующая итерация
После завершения → [Iteration 7: Testing & QA](./iteration-7-testing.md)

# Phase 6: Deployment

**Technical Specification**

| Field | Value |
|-------|-------|
| Phase | 6 of 6 |
| Duration | 1 day |
| Dependencies | Phase 1-5 |
| Owner | DevOps / Backend Team |

---

## Table of Contents

1. [Overview](#overview)
2. [Pre-Deployment Checklist](#pre-deployment-checklist)
3. [Environment Configuration](#environment-configuration)
4. [Database Migration](#database-migration)
5. [Docker Deployment](#docker-deployment)
6. [Kubernetes Deployment](#kubernetes-deployment)
7. [Monitoring & Alerting](#monitoring--alerting)
8. [Rollback Procedures](#rollback-procedures)
9. [Post-Deployment Verification](#post-deployment-verification)
10. [Runbooks](#runbooks)

---

## Overview

### Deployment Strategy

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      DEPLOYMENT PIPELINE                                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1. Pre-flight Checks                                                   │
│     │                                                                    │
│     ├── Run test suite                                                  │
│     ├── Verify configuration                                            │
│     └── Check database connectivity                                     │
│     │                                                                    │
│  2. Database Migration                                                  │
│     │                                                                    │
│     ├── Backup current database                                         │
│     ├── Run migration 004_rewards.sql                                   │
│     └── Verify migration success                                        │
│     │                                                                    │
│  3. Rolling Deployment                                                  │
│     │                                                                    │
│     ├── Deploy new version to staging                                   │
│     ├── Run smoke tests                                                 │
│     ├── Deploy to production (blue-green or rolling)                    │
│     └── Monitor metrics                                                 │
│     │                                                                    │
│  4. Post-Deployment                                                     │
│     │                                                                    │
│     ├── Verify health endpoints                                         │
│     ├── Check Prometheus metrics                                        │
│     ├── Monitor error rates                                             │
│     └── Confirm payout functionality                                    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### Environments

| Environment | Purpose | Node |
|-------------|---------|------|
| **Development** | Local development | Local testnet |
| **Staging** | Pre-production testing | Testnet-10 |
| **Production** | Live mining pool | Mainnet |

---

## Pre-Deployment Checklist

### Mandatory Checks

```bash
# 1. All tests passing
npm run test

# 2. Build succeeds
npm run build

# 3. Lint checks
npm run lint

# 4. Type checks
npx tsc --noEmit

# 5. Security audit
npm audit --audit-level=high

# 6. Check configuration
npm run config:validate
```

### Configuration Validation Script

**File:** `scripts/validate-config.ts`

```typescript
import { configSchema } from '@/config/schema';
import { loadConfig } from '@/config/loader';

async function validateConfig() {
  const requiredEnvVars = [
    'DB_HOST',
    'DB_PASSWORD',
    'NODE_RPC_URL',
    'WALLET_PRIVATE_KEY', // or WALLET_PRIVATE_KEY_FILE
  ];

  // Check required env vars
  const missing = requiredEnvVars.filter(
    (v) => !process.env[v] && !process.env[`${v}_FILE`]
  );

  if (missing.length > 0) {
    console.error('Missing required environment variables:', missing);
    process.exit(1);
  }

  // Validate schema
  try {
    const config = loadConfig();
    console.log('Configuration valid');
    console.log('Strategy:', config.rewards.strategy);
    console.log('Pool Fee:', config.rewards.poolFeePercent, '%');
    console.log('Min Payout:', config.payout.minPayoutAmount.toString(), 'sompi');
    process.exit(0);
  } catch (error) {
    console.error('Configuration invalid:', error);
    process.exit(1);
  }
}

validateConfig();
```

### Wallet Verification

```bash
# Verify wallet has sufficient balance
npm run wallet:check-balance

# Expected output:
# Wallet Address: qaspa1...
# Balance: 1,234,567,890 sompi (12.34 QAS)
# Spendable UTXOs: 15
# Status: OK
```

---

## Environment Configuration

### Production Environment Variables

```bash
# .env.production

# =============================================================================
# DATABASE
# =============================================================================
DB_HOST=postgres.internal
DB_PORT=5432
DB_NAME=qaspa_pool
DB_USER=pool
DB_PASSWORD=${DB_PASSWORD}  # From secrets manager
DB_MAX_CONNECTIONS=50

# =============================================================================
# QASPA NODE
# =============================================================================
NODE_RPC_URL=wss://node.qaspa.io:17110
NETWORK_ID=mainnet

# =============================================================================
# WALLET (PRODUCTION - USE FILE-BASED KEY)
# =============================================================================
WALLET_PRIVATE_KEY_FILE=/secrets/wallet.key.enc
WALLET_KEY_PASSWORD=${WALLET_KEY_PASSWORD}  # From secrets manager
WALLET_MIN_POOL_BALANCE=100000000000  # 1000 QAS minimum reserve

# =============================================================================
# REWARDS
# =============================================================================
REWARD_STRATEGY=PPLNS
POOL_FEE_PERCENT=1
PPLNS_WINDOW_SIZE=100000
MIN_SHARES_FOR_PPLNS=10

# =============================================================================
# PAYOUTS
# =============================================================================
MIN_PAYOUT_AMOUNT=100000000  # 1 QAS
MAX_OUTPUTS_PER_TX=50
PAYOUT_INTERVAL_MS=600000  # 10 minutes
PAYOUT_MAX_RETRIES=3

# =============================================================================
# BLOCKS
# =============================================================================
CONFIRMATIONS_REQUIRED=100
BLOCK_POLL_INTERVAL_MS=10000

# =============================================================================
# STRATUM
# =============================================================================
STRATUM_PORT=5555
VARDIFF_MIN=1
VARDIFF_MAX=1000000
VARDIFF_TARGET_TIME=15
VARDIFF_RETARGET_TIME=90

# =============================================================================
# MONITORING
# =============================================================================
LOG_LEVEL=info
LOG_FORMAT=json
METRICS_ENABLED=true
METRICS_PORT=9090

# =============================================================================
# SERVER
# =============================================================================
PORT=3000
HOST=0.0.0.0
NODE_ENV=production
```

### Secrets Management

```yaml
# kubernetes/secrets.yaml
apiVersion: v1
kind: Secret
metadata:
  name: qaspa-pool-secrets
type: Opaque
stringData:
  DB_PASSWORD: "${DB_PASSWORD}"
  WALLET_KEY_PASSWORD: "${WALLET_KEY_PASSWORD}"
---
apiVersion: v1
kind: Secret
metadata:
  name: wallet-key
type: Opaque
data:
  wallet.key.enc: "${BASE64_ENCRYPTED_KEY}"
```

---

## Database Migration

### Migration Script

**File:** `scripts/migrate.sh`

```bash
#!/bin/bash
set -euo pipefail

# Configuration
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-qaspa_pool}"
DB_USER="${DB_USER:-pool}"
MIGRATIONS_DIR="./sql"

echo "=== Qaspa Pool Database Migration ==="
echo "Host: $DB_HOST:$DB_PORT"
echo "Database: $DB_NAME"
echo ""

# 1. Create backup
echo "Creating backup..."
BACKUP_FILE="backup_$(date +%Y%m%d_%H%M%S).sql"
PGPASSWORD="$DB_PASSWORD" pg_dump \
  -h "$DB_HOST" \
  -p "$DB_PORT" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  --format=custom \
  --file="$BACKUP_FILE"
echo "Backup created: $BACKUP_FILE"

# 2. Check current migration version
echo "Checking current version..."
CURRENT_VERSION=$(PGPASSWORD="$DB_PASSWORD" psql \
  -h "$DB_HOST" \
  -p "$DB_PORT" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  -t -c "SELECT COALESCE(MAX(version), 0) FROM schema_migrations;" 2>/dev/null || echo "0")
echo "Current version: $CURRENT_VERSION"

# 3. Run pending migrations
for migration in $(ls "$MIGRATIONS_DIR"/*.sql | sort); do
  VERSION=$(basename "$migration" | cut -d'_' -f1)

  if [ "$VERSION" -gt "$CURRENT_VERSION" ]; then
    echo "Running migration: $migration"

    PGPASSWORD="$DB_PASSWORD" psql \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d "$DB_NAME" \
      -v ON_ERROR_STOP=1 \
      -f "$migration"

    # Record migration
    PGPASSWORD="$DB_PASSWORD" psql \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d "$DB_NAME" \
      -c "INSERT INTO schema_migrations (version, applied_at) VALUES ($VERSION, NOW());"

    echo "Migration $VERSION applied successfully"
  fi
done

echo ""
echo "=== Migration Complete ==="
```

### Migration SQL: 004_rewards.sql

```sql
-- Migration: 004_rewards
-- Description: Add reward distribution and PPLNS tables

BEGIN;

-- =============================================================================
-- REWARD DISTRIBUTIONS
-- =============================================================================

CREATE TABLE IF NOT EXISTS reward_distributions (
    id BIGSERIAL PRIMARY KEY,
    block_hash VARCHAR(64) NOT NULL UNIQUE,
    strategy_name VARCHAR(50) NOT NULL,
    block_reward BIGINT NOT NULL,
    pool_fee_amount BIGINT NOT NULL,
    total_distributed BIGINT NOT NULL,
    dust_amount BIGINT NOT NULL DEFAULT 0,
    miner_count INTEGER NOT NULL,
    calculation_time_ms DOUBLE PRECISION,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_reward_distributions_created
    ON reward_distributions(created_at DESC);

-- =============================================================================
-- MINER REWARDS
-- =============================================================================

CREATE TABLE IF NOT EXISTS miner_rewards (
    id BIGSERIAL PRIMARY KEY,
    distribution_id BIGINT NOT NULL REFERENCES reward_distributions(id),
    miner_id VARCHAR(255) NOT NULL,
    amount BIGINT NOT NULL,
    share_count INTEGER,
    share_percentage DECIMAL(8, 4),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_miner_rewards_distribution
    ON miner_rewards(distribution_id);
CREATE INDEX idx_miner_rewards_miner
    ON miner_rewards(miner_id);

-- =============================================================================
-- SHARES INDEX FOR PPLNS
-- =============================================================================

-- Optimize share queries for PPLNS window
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_shares_pplns_window
    ON shares(daa_score DESC, miner_id, difficulty)
    WHERE is_valid = true;

-- =============================================================================
-- UPDATE BLOCKS TABLE
-- =============================================================================

ALTER TABLE blocks
    ADD COLUMN IF NOT EXISTS rewards_distributed BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS rewards_distributed_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_blocks_rewards_pending
    ON blocks(created_at)
    WHERE rewards_distributed = false AND is_confirmed = true;

-- =============================================================================
-- UPDATE MINERS TABLE (balance tracking)
-- =============================================================================

-- Ensure balance column exists and has correct type
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'miners' AND column_name = 'balance'
    ) THEN
        ALTER TABLE miners ADD COLUMN balance BIGINT DEFAULT 0;
    END IF;
END $$;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_miners_balance_pending
    ON miners(balance DESC)
    WHERE balance > 0;

-- =============================================================================
-- PAYOUTS TABLE UPDATES
-- =============================================================================

ALTER TABLE payouts
    ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_error TEXT;

COMMIT;
```

### Rollback SQL

**File:** `sql/004_rewards_rollback.sql`

```sql
-- Rollback: 004_rewards

BEGIN;

-- Remove new columns from blocks
ALTER TABLE blocks
    DROP COLUMN IF EXISTS rewards_distributed,
    DROP COLUMN IF EXISTS rewards_distributed_at;

-- Remove new columns from payouts
ALTER TABLE payouts
    DROP COLUMN IF EXISTS retry_count,
    DROP COLUMN IF EXISTS last_error;

-- Drop new tables
DROP TABLE IF EXISTS miner_rewards;
DROP TABLE IF EXISTS reward_distributions;

-- Drop indexes
DROP INDEX IF EXISTS idx_shares_pplns_window;
DROP INDEX IF EXISTS idx_blocks_rewards_pending;
DROP INDEX IF EXISTS idx_miners_balance_pending;

-- Remove from migrations table
DELETE FROM schema_migrations WHERE version = 4;

COMMIT;
```

---

## Docker Deployment

### Dockerfile

```dockerfile
# Dockerfile
FROM node:20-slim AS builder

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Build
COPY . .
RUN npm run build

# Production image
FROM node:20-slim AS runner

WORKDIR /app

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy built application
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/sql ./sql

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 pool && \
    chown -R pool:nodejs /app

USER pool

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/health/live || exit 1

EXPOSE 3000 5555 9090

CMD ["node", "dist/index.js"]
```

### Docker Compose

**File:** `docker-compose.production.yml`

```yaml
version: '3.8'

services:
  pool:
    image: qaspa-pool:latest
    build:
      context: .
      dockerfile: Dockerfile
    restart: unless-stopped
    ports:
      - "3000:3000"   # API
      - "5555:5555"   # Stratum
      - "9090:9090"   # Metrics
    environment:
      - NODE_ENV=production
    env_file:
      - .env.production
    volumes:
      - ./secrets:/secrets:ro
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - pool-network
    deploy:
      resources:
        limits:
          memory: 2G
          cpus: '2'
        reservations:
          memory: 512M
          cpus: '0.5'

  postgres:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: pool
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: qaspa_pool
    volumes:
      - postgres-data:/var/lib/postgresql/data
      - ./sql:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U pool -d qaspa_pool"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - pool-network

  prometheus:
    image: prom/prometheus:latest
    restart: unless-stopped
    ports:
      - "9091:9090"
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prometheus-data:/prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
      - '--storage.tsdb.retention.time=30d'
    networks:
      - pool-network

  grafana:
    image: grafana/grafana:latest
    restart: unless-stopped
    ports:
      - "3001:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_PASSWORD}
    volumes:
      - grafana-data:/var/lib/grafana
      - ./monitoring/grafana/dashboards:/etc/grafana/provisioning/dashboards:ro
      - ./monitoring/grafana/datasources:/etc/grafana/provisioning/datasources:ro
    networks:
      - pool-network

volumes:
  postgres-data:
  prometheus-data:
  grafana-data:

networks:
  pool-network:
    driver: bridge
```

---

## Kubernetes Deployment

### Deployment Manifest

**File:** `kubernetes/deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: qaspa-pool
  labels:
    app: qaspa-pool
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app: qaspa-pool
  template:
    metadata:
      labels:
        app: qaspa-pool
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "9090"
    spec:
      serviceAccountName: qaspa-pool
      containers:
        - name: pool
          image: gcr.io/project/qaspa-pool:latest
          imagePullPolicy: Always
          ports:
            - name: http
              containerPort: 3000
            - name: stratum
              containerPort: 5555
            - name: metrics
              containerPort: 9090
          envFrom:
            - configMapRef:
                name: qaspa-pool-config
            - secretRef:
                name: qaspa-pool-secrets
          volumeMounts:
            - name: wallet-key
              mountPath: /secrets
              readOnly: true
          resources:
            requests:
              memory: "512Mi"
              cpu: "500m"
            limits:
              memory: "2Gi"
              cpu: "2000m"
          livenessProbe:
            httpGet:
              path: /health/live
              port: http
            initialDelaySeconds: 10
            periodSeconds: 10
            timeoutSeconds: 5
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /health/ready
              port: http
            initialDelaySeconds: 5
            periodSeconds: 5
            timeoutSeconds: 3
            failureThreshold: 3
      volumes:
        - name: wallet-key
          secret:
            secretName: wallet-key
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                labelSelector:
                  matchExpressions:
                    - key: app
                      operator: In
                      values:
                        - qaspa-pool
                topologyKey: kubernetes.io/hostname
---
apiVersion: v1
kind: Service
metadata:
  name: qaspa-pool
spec:
  type: ClusterIP
  ports:
    - name: http
      port: 3000
      targetPort: http
    - name: stratum
      port: 5555
      targetPort: stratum
    - name: metrics
      port: 9090
      targetPort: metrics
  selector:
    app: qaspa-pool
---
apiVersion: v1
kind: Service
metadata:
  name: qaspa-pool-stratum
spec:
  type: LoadBalancer
  ports:
    - name: stratum
      port: 5555
      targetPort: stratum
  selector:
    app: qaspa-pool
```

### ConfigMap

**File:** `kubernetes/configmap.yaml`

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: qaspa-pool-config
data:
  NODE_ENV: "production"
  DB_HOST: "postgres.database.svc.cluster.local"
  DB_PORT: "5432"
  DB_NAME: "qaspa_pool"
  DB_USER: "pool"
  NODE_RPC_URL: "wss://node.qaspa.io:17110"
  NETWORK_ID: "mainnet"
  REWARD_STRATEGY: "PPLNS"
  POOL_FEE_PERCENT: "1"
  PPLNS_WINDOW_SIZE: "100000"
  MIN_PAYOUT_AMOUNT: "100000000"
  STRATUM_PORT: "5555"
  METRICS_ENABLED: "true"
  LOG_LEVEL: "info"
  LOG_FORMAT: "json"
```

---

## Monitoring & Alerting

### Prometheus Configuration

**File:** `monitoring/prometheus.yml`

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

alerting:
  alertmanagers:
    - static_configs:
        - targets:
            - alertmanager:9093

rule_files:
  - /etc/prometheus/rules/*.yml

scrape_configs:
  - job_name: 'qaspa-pool'
    static_configs:
      - targets: ['pool:9090']
    relabel_configs:
      - source_labels: [__address__]
        target_label: instance
        regex: '(.+):\d+'
        replacement: '${1}'

  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres-exporter:9187']
```

### Alerting Rules

**File:** `monitoring/rules/pool-alerts.yml`

```yaml
groups:
  - name: qaspa-pool
    interval: 30s
    rules:
      # Critical Alerts
      - alert: PoolWalletBalanceCritical
        expr: qaspa_pool_wallet_balance_sompi < 10000000000  # < 100 QAS
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Pool wallet balance critically low"
          description: "Pool wallet has {{ $value | humanize }} sompi remaining"

      - alert: PayoutFailureRateHigh
        expr: |
          rate(qaspa_pool_payouts_failed_total[5m])
          / rate(qaspa_pool_payouts_completed_total[5m]) > 0.1
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High payout failure rate"
          description: "{{ $value | humanizePercentage }} of payouts failing"

      - alert: RewardDistributionFailed
        expr: increase(qaspa_pool_reward_distribution_errors_total[10m]) > 0
        for: 0m
        labels:
          severity: critical
        annotations:
          summary: "Reward distribution failed"
          description: "{{ $value }} reward distribution errors in last 10 minutes"

      # Warning Alerts
      - alert: PoolWalletBalanceLow
        expr: qaspa_pool_wallet_balance_sompi < 100000000000  # < 1000 QAS
        for: 30m
        labels:
          severity: warning
        annotations:
          summary: "Pool wallet balance is low"
          description: "Consider adding funds to pool wallet"

      - alert: HighPendingPayouts
        expr: qaspa_pool_pending_payouts > 100
        for: 1h
        labels:
          severity: warning
        annotations:
          summary: "Many pending payouts"
          description: "{{ $value }} payouts waiting to be processed"

      - alert: ShareSubmissionRateLow
        expr: rate(qaspa_pool_shares_submitted_total[5m]) < 1
        for: 15m
        labels:
          severity: warning
        annotations:
          summary: "Low share submission rate"
          description: "Pool receiving very few shares - possible connectivity issue"

      # Info Alerts
      - alert: BlockFound
        expr: increase(qaspa_pool_blocks_found_total[1m]) > 0
        for: 0m
        labels:
          severity: info
        annotations:
          summary: "New block found!"
          description: "Pool found a new block"
```

### Grafana Dashboard

**File:** `monitoring/grafana/dashboards/pool.json`

```json
{
  "title": "Qaspa Pool Overview",
  "uid": "qaspa-pool-main",
  "panels": [
    {
      "title": "Pool Wallet Balance",
      "type": "stat",
      "gridPos": { "h": 4, "w": 6, "x": 0, "y": 0 },
      "targets": [
        {
          "expr": "qaspa_pool_wallet_balance_sompi / 100000000",
          "legendFormat": "Balance (QAS)"
        }
      ]
    },
    {
      "title": "Hashrate (Last Hour)",
      "type": "graph",
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 4 },
      "targets": [
        {
          "expr": "sum(rate(qaspa_pool_shares_difficulty_total[5m])) * 65536",
          "legendFormat": "Pool Hashrate"
        }
      ]
    },
    {
      "title": "Active Miners",
      "type": "stat",
      "gridPos": { "h": 4, "w": 6, "x": 6, "y": 0 },
      "targets": [
        {
          "expr": "qaspa_pool_active_miners",
          "legendFormat": "Miners"
        }
      ]
    },
    {
      "title": "Payouts Processed",
      "type": "graph",
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 4 },
      "targets": [
        {
          "expr": "rate(qaspa_pool_payouts_completed_total[1h])",
          "legendFormat": "Completed"
        },
        {
          "expr": "rate(qaspa_pool_payouts_failed_total[1h])",
          "legendFormat": "Failed"
        }
      ]
    },
    {
      "title": "Reward Distribution Time",
      "type": "graph",
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 12 },
      "targets": [
        {
          "expr": "histogram_quantile(0.95, rate(qaspa_pool_reward_distribution_seconds_bucket[5m]))",
          "legendFormat": "p95"
        },
        {
          "expr": "histogram_quantile(0.50, rate(qaspa_pool_reward_distribution_seconds_bucket[5m]))",
          "legendFormat": "p50"
        }
      ]
    },
    {
      "title": "Blocks Found (24h)",
      "type": "stat",
      "gridPos": { "h": 4, "w": 6, "x": 12, "y": 0 },
      "targets": [
        {
          "expr": "increase(qaspa_pool_blocks_found_total[24h])",
          "legendFormat": "Blocks"
        }
      ]
    }
  ]
}
```

---

## Rollback Procedures

### Quick Rollback

```bash
#!/bin/bash
# scripts/rollback.sh

set -euo pipefail

echo "=== Qaspa Pool Rollback ==="

# 1. Get previous version
CURRENT_VERSION=$(kubectl get deployment qaspa-pool -o jsonpath='{.spec.template.spec.containers[0].image}')
PREVIOUS_VERSION="${1:-}"

if [ -z "$PREVIOUS_VERSION" ]; then
  echo "Usage: ./rollback.sh <previous-version>"
  echo "Current version: $CURRENT_VERSION"
  exit 1
fi

echo "Rolling back from $CURRENT_VERSION to $PREVIOUS_VERSION"

# 2. Update deployment
kubectl set image deployment/qaspa-pool pool="gcr.io/project/qaspa-pool:$PREVIOUS_VERSION"

# 3. Wait for rollout
kubectl rollout status deployment/qaspa-pool --timeout=300s

# 4. Verify health
echo "Verifying health..."
sleep 10
kubectl exec -it deploy/qaspa-pool -- curl -s http://localhost:3000/health/ready

echo "=== Rollback Complete ==="
```

### Database Rollback

```bash
#!/bin/bash
# scripts/db-rollback.sh

set -euo pipefail

BACKUP_FILE="${1:-}"

if [ -z "$BACKUP_FILE" ]; then
  echo "Usage: ./db-rollback.sh <backup-file>"
  exit 1
fi

echo "=== Database Rollback ==="
echo "Backup file: $BACKUP_FILE"

# 1. Confirm
read -p "This will restore the database from backup. Continue? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "Aborted"
  exit 1
fi

# 2. Stop pool service
echo "Stopping pool service..."
kubectl scale deployment qaspa-pool --replicas=0
sleep 10

# 3. Restore database
echo "Restoring database..."
PGPASSWORD="$DB_PASSWORD" pg_restore \
  -h "$DB_HOST" \
  -p "$DB_PORT" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  --clean \
  --if-exists \
  "$BACKUP_FILE"

# 4. Run rollback migration if needed
echo "Running migration rollback..."
PGPASSWORD="$DB_PASSWORD" psql \
  -h "$DB_HOST" \
  -p "$DB_PORT" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  -f sql/004_rewards_rollback.sql

# 5. Restart pool service
echo "Restarting pool service..."
kubectl scale deployment qaspa-pool --replicas=2
kubectl rollout status deployment/qaspa-pool

echo "=== Database Rollback Complete ==="
```

### Feature Flag Rollback

```typescript
// Instant rollback via config
// Set REWARD_STRATEGY=SOLO to disable new reward system

// The system will automatically:
// 1. Use Solo strategy (current behavior)
// 2. Continue processing payouts normally
// 3. No database changes needed
```

---

## Post-Deployment Verification

### Smoke Tests

```bash
#!/bin/bash
# scripts/smoke-test.sh

set -euo pipefail

POOL_URL="${POOL_URL:-http://localhost:3000}"

echo "=== Smoke Tests ==="

# 1. Health check
echo "1. Health check..."
curl -sf "$POOL_URL/health" | jq .
echo "   OK"

# 2. Metrics endpoint
echo "2. Metrics endpoint..."
curl -sf "$POOL_URL/metrics" | head -5
echo "   OK"

# 3. Check wallet balance
echo "3. Wallet balance..."
BALANCE=$(curl -sf "$POOL_URL/api/admin/wallet/balance" | jq -r '.balance')
echo "   Balance: $BALANCE sompi"
if [ "$BALANCE" -lt 1000000000 ]; then
  echo "   WARNING: Balance is low!"
fi

# 4. Check strategy
echo "4. Current strategy..."
STRATEGY=$(curl -sf "$POOL_URL/api/admin/config" | jq -r '.rewards.strategy')
echo "   Strategy: $STRATEGY"

# 5. Check recent blocks
echo "5. Recent blocks..."
curl -sf "$POOL_URL/api/blocks?limit=5" | jq -r '.[] | "\(.hash[0:16])... - \(.confirmations) confirmations"'

echo ""
echo "=== All Smoke Tests Passed ==="
```

### Verification Checklist

```markdown
## Post-Deployment Verification

### Immediate (0-5 minutes)
- [ ] Health endpoint returns 200
- [ ] Metrics endpoint accessible
- [ ] Stratum port accepting connections
- [ ] No error logs in last 5 minutes

### Short-term (5-30 minutes)
- [ ] Miners reconnecting successfully
- [ ] Shares being submitted
- [ ] Share difficulty adjusting correctly
- [ ] Database writes successful

### Medium-term (1-4 hours)
- [ ] Block found (if lucky) / reward calculation works
- [ ] Payout processing (if any pending)
- [ ] No memory leaks (stable memory usage)
- [ ] No increasing error rate

### Daily Check
- [ ] Pool luck within expected range
- [ ] All pending payouts processed
- [ ] No orphaned blocks
- [ ] Wallet balance healthy
```

---

## Runbooks

### Runbook: Low Wallet Balance

```markdown
## Runbook: Low Wallet Balance Alert

### Symptoms
- Alert: PoolWalletBalanceLow or PoolWalletBalanceCritical
- Payouts may be failing or paused

### Immediate Actions
1. Check current balance:
   ```bash
   curl -s http://pool:3000/api/admin/wallet/balance | jq
   ```

2. Check pending payouts:
   ```bash
   curl -s http://pool:3000/api/admin/payouts/pending | jq
   ```

3. If balance < 100 QAS:
   - Pause payout processor (optional)
   - Fund wallet from reserve

### Resolution
1. Transfer funds to pool wallet address
2. Wait for confirmation (100 DAA scores)
3. Verify balance updated
4. Resume payouts if paused

### Prevention
- Set up low balance alert at 1000 QAS
- Monitor daily payout volume trends
- Maintain 7-day reserve minimum
```

### Runbook: Reward Distribution Failed

```markdown
## Runbook: Reward Distribution Failed

### Symptoms
- Alert: RewardDistributionFailed
- Block confirmed but no rewards distributed
- Error logs showing strategy calculation errors

### Immediate Actions
1. Check error logs:
   ```bash
   kubectl logs -l app=qaspa-pool --since=10m | grep -i "reward\|error"
   ```

2. Identify affected block:
   ```bash
   curl -s http://pool:3000/api/blocks?is_confirmed=true&rewards_distributed=false | jq
   ```

### Root Cause Analysis
- Check if shares exist in window
- Verify miner data is valid
- Check database connectivity

### Resolution
1. Fix underlying issue
2. Manually trigger reward distribution:
   ```bash
   curl -X POST http://pool:3000/api/admin/blocks/{blockHash}/distribute
   ```
3. Verify distribution completed
4. Check miner balances updated

### Prevention
- Increase minSharesForPplns if share window often empty
- Add monitoring for share submission rate
- Test strategy with edge cases
```

### Runbook: High Payout Failure Rate

```markdown
## Runbook: High Payout Failure Rate

### Symptoms
- Alert: PayoutFailureRateHigh
- Many failed payouts in queue
- Miners complaining about missing payments

### Immediate Actions
1. Check failed payouts:
   ```bash
   curl -s http://pool:3000/api/admin/payouts?status=failed | jq
   ```

2. Check wallet status:
   ```bash
   curl -s http://pool:3000/health/ready | jq
   ```

3. Check RPC connection:
   ```bash
   kubectl exec -it deploy/qaspa-pool -- curl -s ws://node:17110/info
   ```

### Root Causes & Solutions

| Cause | Solution |
|-------|----------|
| Insufficient balance | Fund wallet |
| RPC connection lost | Restart pool or check node |
| Invalid addresses | Mark as failed, investigate |
| Dust outputs | Adjust minimum payout |

### Resolution
1. Fix underlying issue
2. Retry failed payouts:
   ```bash
   curl -X POST http://pool:3000/api/admin/payouts/retry-failed
   ```
3. Monitor retry results

### Prevention
- Monitor wallet balance
- Set up RPC health checks
- Validate addresses on miner registration
```

---

## Checklist

### Pre-Deployment
- [ ] All tests passing
- [ ] Configuration validated
- [ ] Database backup created
- [ ] Rollback plan reviewed
- [ ] Team notified

### Deployment
- [ ] Migration applied
- [ ] Application deployed
- [ ] Health checks passing
- [ ] Metrics flowing

### Post-Deployment
- [ ] Smoke tests passed
- [ ] Grafana dashboards green
- [ ] No error spikes
- [ ] First payout successful

---

## Summary

All documentation for the Wallet Integration + PPLNS Reward System has been created:

| Document | Description |
|----------|-------------|
| `00-overview.md` | High-level architecture and goals |
| `01-infrastructure.md` | Configuration, migrations, interfaces |
| `02-wallet-module.md` | Wallet implementation with kaspa-wasm |
| `03-reward-strategies.md` | PPLNS, PPS, Solo strategies |
| `04-integration.md` | Wiring modules together |
| `05-testing.md` | Unit, integration, E2E tests |
| `06-deployment.md` | Production deployment guide |

**Total Implementation Time:** 15 working days

Ready to proceed with implementation on your command.

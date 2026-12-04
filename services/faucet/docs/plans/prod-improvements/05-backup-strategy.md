# Итерация 5: Backup Strategy

## Цель

Реализовать автоматизированную стратегию резервного копирования:
- PostgreSQL базы данных
- Redis (rate limits, whitelist)
- Конфигурации и секретов
- Recovery procedures

## Текущее состояние

### Что есть
- PostgreSQL с SeaORM миграциями
- Redis для rate limiting и whitelist
- Секреты в environment variables
- Таблицы: claims, audit_log, pending_transactions

### Чего нет
- Автоматические backups
- Point-in-time recovery
- Disaster recovery план
- Backup verification

## Требования

### Recovery Point Objective (RPO)
- **PostgreSQL**: 1 час (данные о claims критичны)
- **Redis**: 24 часа (rate limits восстанавливаются автоматически)
- **Secrets**: 0 (должны быть в secrets manager)

### Recovery Time Objective (RTO)
- **Full recovery**: < 4 часа
- **Partial recovery (DB only)**: < 1 час

### Retention Policy
- **Daily backups**: 7 дней
- **Weekly backups**: 4 недели
- **Monthly backups**: 12 месяцев

## Архитектура решения

### Структура файлов

```
deploy/
├── backup/
│   ├── scripts/
│   │   ├── backup-postgres.sh
│   │   ├── backup-redis.sh
│   │   ├── restore-postgres.sh
│   │   ├── restore-redis.sh
│   │   └── verify-backup.sh
│   ├── kubernetes/
│   │   ├── cronjob-postgres.yaml
│   │   ├── cronjob-redis.yaml
│   │   └── cronjob-verify.yaml
│   └── docker/
│       └── Dockerfile.backup
└── docs/
    └── disaster-recovery.md
```

## Детальная реализация

### PostgreSQL Backup Script

```bash
#!/bin/bash
# deploy/backup/scripts/backup-postgres.sh

set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
S3_BUCKET="${S3_BUCKET:-}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="faucet_${TIMESTAMP}.sql.gz"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" >&2
}

# Validate environment
if [[ -z "${DATABASE_URL:-}" ]]; then
    error "DATABASE_URL is not set"
    exit 1
fi

# Parse DATABASE_URL
# Format: postgres://user:password@host:port/database
if [[ $DATABASE_URL =~ postgres://([^:]+):([^@]+)@([^:]+):([0-9]+)/(.+) ]]; then
    PGUSER="${BASH_REMATCH[1]}"
    PGPASSWORD="${BASH_REMATCH[2]}"
    PGHOST="${BASH_REMATCH[3]}"
    PGPORT="${BASH_REMATCH[4]}"
    PGDATABASE="${BASH_REMATCH[5]}"
else
    error "Invalid DATABASE_URL format"
    exit 1
fi

export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE

# Create backup directory
mkdir -p "${BACKUP_DIR}"

log "Starting PostgreSQL backup..."
log "Database: ${PGDATABASE}@${PGHOST}:${PGPORT}"

# Create backup with pg_dump
# --no-owner: don't include ownership commands (for portability)
# --no-acl: don't include access control commands
# --clean: include DROP commands before CREATE
# --if-exists: use IF EXISTS with DROP commands
pg_dump \
    --format=plain \
    --no-owner \
    --no-acl \
    --clean \
    --if-exists \
    | gzip > "${BACKUP_DIR}/${BACKUP_FILE}"

BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_FILE}" | cut -f1)
log "Backup created: ${BACKUP_FILE} (${BACKUP_SIZE})"

# Verify backup integrity
log "Verifying backup integrity..."
if gunzip -t "${BACKUP_DIR}/${BACKUP_FILE}"; then
    log "Backup integrity verified"
else
    error "Backup integrity check failed!"
    exit 1
fi

# Upload to S3 if configured
if [[ -n "${S3_BUCKET}" ]]; then
    log "Uploading to S3: ${S3_BUCKET}"

    # Determine backup type for S3 path
    DAY_OF_WEEK=$(date +%u)
    DAY_OF_MONTH=$(date +%d)

    if [[ "${DAY_OF_MONTH}" == "01" ]]; then
        S3_PREFIX="monthly"
    elif [[ "${DAY_OF_WEEK}" == "7" ]]; then
        S3_PREFIX="weekly"
    else
        S3_PREFIX="daily"
    fi

    aws s3 cp \
        "${BACKUP_DIR}/${BACKUP_FILE}" \
        "s3://${S3_BUCKET}/postgres/${S3_PREFIX}/${BACKUP_FILE}" \
        --storage-class STANDARD_IA

    log "Uploaded to s3://${S3_BUCKET}/postgres/${S3_PREFIX}/${BACKUP_FILE}"
fi

# Clean up old local backups
log "Cleaning up backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -name "faucet_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

# Count remaining backups
BACKUP_COUNT=$(find "${BACKUP_DIR}" -name "faucet_*.sql.gz" | wc -l)
log "Backup complete. Total local backups: ${BACKUP_COUNT}"

# Output backup metadata for monitoring
cat << EOF
{
  "status": "success",
  "timestamp": "$(date -Iseconds)",
  "file": "${BACKUP_FILE}",
  "size_bytes": $(stat -f%z "${BACKUP_DIR}/${BACKUP_FILE}" 2>/dev/null || stat -c%s "${BACKUP_DIR}/${BACKUP_FILE}"),
  "database": "${PGDATABASE}",
  "s3_uploaded": $([ -n "${S3_BUCKET}" ] && echo "true" || echo "false")
}
EOF
```

### PostgreSQL Restore Script

```bash
#!/bin/bash
# deploy/backup/scripts/restore-postgres.sh

set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups/postgres}"
S3_BUCKET="${S3_BUCKET:-}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log() { echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"; }
warn() { echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING:${NC} $1"; }
error() { echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" >&2; }

usage() {
    echo "Usage: $0 <backup_file> [--dry-run] [--from-s3]"
    echo ""
    echo "Arguments:"
    echo "  backup_file    Backup file to restore (e.g., faucet_20240101_120000.sql.gz)"
    echo ""
    echo "Options:"
    echo "  --dry-run      Show what would be done without actually restoring"
    echo "  --from-s3      Download backup from S3 first"
    echo ""
    echo "Examples:"
    echo "  $0 faucet_20240101_120000.sql.gz"
    echo "  $0 faucet_20240101_120000.sql.gz --dry-run"
    echo "  $0 daily/faucet_20240101_120000.sql.gz --from-s3"
    exit 1
}

# Parse arguments
BACKUP_FILE=""
DRY_RUN=false
FROM_S3=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        --from-s3)
            FROM_S3=true
            shift
            ;;
        -h|--help)
            usage
            ;;
        *)
            BACKUP_FILE="$1"
            shift
            ;;
    esac
done

if [[ -z "${BACKUP_FILE}" ]]; then
    error "Backup file is required"
    usage
fi

# Validate environment
if [[ -z "${DATABASE_URL:-}" ]]; then
    error "DATABASE_URL is not set"
    exit 1
fi

# Parse DATABASE_URL
if [[ $DATABASE_URL =~ postgres://([^:]+):([^@]+)@([^:]+):([0-9]+)/(.+) ]]; then
    PGUSER="${BASH_REMATCH[1]}"
    PGPASSWORD="${BASH_REMATCH[2]}"
    PGHOST="${BASH_REMATCH[3]}"
    PGPORT="${BASH_REMATCH[4]}"
    PGDATABASE="${BASH_REMATCH[5]}"
else
    error "Invalid DATABASE_URL format"
    exit 1
fi

export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE

# Download from S3 if requested
if [[ "${FROM_S3}" == "true" ]]; then
    if [[ -z "${S3_BUCKET}" ]]; then
        error "S3_BUCKET is not set"
        exit 1
    fi

    log "Downloading from S3: s3://${S3_BUCKET}/postgres/${BACKUP_FILE}"
    LOCAL_FILE="${BACKUP_DIR}/$(basename ${BACKUP_FILE})"

    if [[ "${DRY_RUN}" == "true" ]]; then
        log "[DRY RUN] Would download: s3://${S3_BUCKET}/postgres/${BACKUP_FILE}"
    else
        mkdir -p "${BACKUP_DIR}"
        aws s3 cp "s3://${S3_BUCKET}/postgres/${BACKUP_FILE}" "${LOCAL_FILE}"
        BACKUP_FILE="${LOCAL_FILE}"
    fi
else
    BACKUP_FILE="${BACKUP_DIR}/${BACKUP_FILE}"
fi

# Check if backup file exists
if [[ ! -f "${BACKUP_FILE}" ]] && [[ "${DRY_RUN}" == "false" ]]; then
    error "Backup file not found: ${BACKUP_FILE}"
    exit 1
fi

log "Restore configuration:"
log "  Source: ${BACKUP_FILE}"
log "  Target: ${PGDATABASE}@${PGHOST}:${PGPORT}"
log "  Dry run: ${DRY_RUN}"

# Confirmation prompt (unless dry-run)
if [[ "${DRY_RUN}" == "false" ]]; then
    warn "This will OVERWRITE all data in ${PGDATABASE}!"
    read -p "Are you sure you want to continue? (yes/no): " CONFIRM

    if [[ "${CONFIRM}" != "yes" ]]; then
        log "Restore cancelled"
        exit 0
    fi
fi

# Create pre-restore backup
if [[ "${DRY_RUN}" == "false" ]]; then
    PRE_RESTORE_BACKUP="${BACKUP_DIR}/pre_restore_$(date +%Y%m%d_%H%M%S).sql.gz"
    log "Creating pre-restore backup: ${PRE_RESTORE_BACKUP}"
    pg_dump --format=plain --no-owner --no-acl | gzip > "${PRE_RESTORE_BACKUP}"
    log "Pre-restore backup created"
fi

# Restore database
log "Starting restore..."

if [[ "${DRY_RUN}" == "true" ]]; then
    log "[DRY RUN] Would restore from: ${BACKUP_FILE}"
    log "[DRY RUN] Commands that would run:"
    echo "  gunzip -c ${BACKUP_FILE} | psql"
else
    # Terminate existing connections
    log "Terminating existing connections..."
    psql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${PGDATABASE}' AND pid <> pg_backend_pid();" || true

    # Restore
    gunzip -c "${BACKUP_FILE}" | psql --single-transaction

    log "Restore completed successfully"
fi

# Verify restore
if [[ "${DRY_RUN}" == "false" ]]; then
    log "Verifying restore..."

    # Check table counts
    CLAIMS_COUNT=$(psql -t -c "SELECT COUNT(*) FROM claims;")
    AUDIT_COUNT=$(psql -t -c "SELECT COUNT(*) FROM audit_log;")

    log "Verification results:"
    log "  Claims: ${CLAIMS_COUNT} records"
    log "  Audit log: ${AUDIT_COUNT} records"
fi

log "Restore process complete"
```

### Redis Backup Script

```bash
#!/bin/bash
# deploy/backup/scripts/backup-redis.sh

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups/redis}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
S3_BUCKET="${S3_BUCKET:-}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="redis_${TIMESTAMP}.rdb"

log() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1"; }
error() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] ERROR: $1" >&2; }

# Validate environment
if [[ -z "${REDIS_URL:-}" ]]; then
    error "REDIS_URL is not set"
    exit 1
fi

# Parse REDIS_URL: redis://[:password@]host:port[/db]
if [[ $REDIS_URL =~ redis://(:([^@]+)@)?([^:]+):([0-9]+)(/([0-9]+))? ]]; then
    REDIS_PASSWORD="${BASH_REMATCH[2]:-}"
    REDIS_HOST="${BASH_REMATCH[3]}"
    REDIS_PORT="${BASH_REMATCH[4]}"
    REDIS_DB="${BASH_REMATCH[6]:-0}"
else
    error "Invalid REDIS_URL format"
    exit 1
fi

mkdir -p "${BACKUP_DIR}"

log "Starting Redis backup..."
log "Redis: ${REDIS_HOST}:${REDIS_PORT}/${REDIS_DB}"

# Build redis-cli command
REDIS_CLI="redis-cli -h ${REDIS_HOST} -p ${REDIS_PORT}"
if [[ -n "${REDIS_PASSWORD}" ]]; then
    REDIS_CLI="${REDIS_CLI} -a ${REDIS_PASSWORD}"
fi

# Trigger BGSAVE
log "Triggering BGSAVE..."
${REDIS_CLI} BGSAVE

# Wait for BGSAVE to complete
log "Waiting for BGSAVE to complete..."
while true; do
    LASTSAVE_BEFORE=$(${REDIS_CLI} LASTSAVE | tail -1)
    sleep 1
    LASTSAVE_AFTER=$(${REDIS_CLI} LASTSAVE | tail -1)

    if [[ "${LASTSAVE_BEFORE}" != "${LASTSAVE_AFTER}" ]] || \
       [[ $(${REDIS_CLI} INFO persistence | grep rdb_bgsave_in_progress | cut -d: -f2 | tr -d '\r') == "0" ]]; then
        break
    fi
done

log "BGSAVE completed"

# Get RDB file path from Redis config
REDIS_DIR=$(${REDIS_CLI} CONFIG GET dir | tail -1)
REDIS_DBFILENAME=$(${REDIS_CLI} CONFIG GET dbfilename | tail -1)
RDB_PATH="${REDIS_DIR}/${REDIS_DBFILENAME}"

# Copy RDB file
# Note: This works if backup script runs on same host as Redis
# For remote Redis, you might need different approach (Redis Enterprise, etc)
if [[ -f "${RDB_PATH}" ]]; then
    cp "${RDB_PATH}" "${BACKUP_DIR}/${BACKUP_FILE}"
    gzip "${BACKUP_DIR}/${BACKUP_FILE}"
    BACKUP_FILE="${BACKUP_FILE}.gz"
    log "RDB backup created: ${BACKUP_FILE}"
else
    # Alternative: Export keys as JSON
    log "RDB file not accessible, exporting keys..."

    ${REDIS_CLI} -n ${REDIS_DB} --scan --pattern "*" | while read key; do
        TYPE=$(${REDIS_CLI} -n ${REDIS_DB} TYPE "${key}" | tail -1)
        TTL=$(${REDIS_CLI} -n ${REDIS_DB} TTL "${key}" | tail -1)

        case ${TYPE} in
            string)
                VALUE=$(${REDIS_CLI} -n ${REDIS_DB} GET "${key}")
                echo "{\"key\":\"${key}\",\"type\":\"string\",\"value\":\"${VALUE}\",\"ttl\":${TTL}}"
                ;;
            hash)
                VALUE=$(${REDIS_CLI} -n ${REDIS_DB} HGETALL "${key}")
                echo "{\"key\":\"${key}\",\"type\":\"hash\",\"value\":\"${VALUE}\",\"ttl\":${TTL}}"
                ;;
            set)
                VALUE=$(${REDIS_CLI} -n ${REDIS_DB} SMEMBERS "${key}")
                echo "{\"key\":\"${key}\",\"type\":\"set\",\"value\":\"${VALUE}\",\"ttl\":${TTL}}"
                ;;
        esac
    done | gzip > "${BACKUP_DIR}/${BACKUP_FILE%.rdb.gz}.json.gz"

    BACKUP_FILE="${BACKUP_FILE%.rdb.gz}.json.gz"
    log "JSON backup created: ${BACKUP_FILE}"
fi

BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_FILE}" | cut -f1)
log "Backup size: ${BACKUP_SIZE}"

# Upload to S3 if configured
if [[ -n "${S3_BUCKET}" ]]; then
    log "Uploading to S3..."
    aws s3 cp \
        "${BACKUP_DIR}/${BACKUP_FILE}" \
        "s3://${S3_BUCKET}/redis/${BACKUP_FILE}" \
        --storage-class STANDARD_IA
    log "Uploaded to S3"
fi

# Cleanup old backups
find "${BACKUP_DIR}" -name "redis_*" -mtime +${RETENTION_DAYS} -delete

log "Redis backup complete"
```

### Backup Verification Script

```bash
#!/bin/bash
# deploy/backup/scripts/verify-backup.sh

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
ALERT_WEBHOOK="${ALERT_WEBHOOK:-}"

log() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1"; }
error() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] ERROR: $1" >&2; }

send_alert() {
    local message="$1"
    local severity="${2:-warning}"

    if [[ -n "${ALERT_WEBHOOK}" ]]; then
        curl -s -X POST "${ALERT_WEBHOOK}" \
            -H "Content-Type: application/json" \
            -d "{\"text\": \"[${severity}] Faucet Backup: ${message}\"}"
    fi

    error "${message}"
}

ERRORS=0

# Check PostgreSQL backups
log "Checking PostgreSQL backups..."
PG_LATEST=$(find "${BACKUP_DIR}/postgres" -name "faucet_*.sql.gz" -type f -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)

if [[ -z "${PG_LATEST}" ]]; then
    send_alert "No PostgreSQL backup found!" "critical"
    ((ERRORS++))
else
    PG_AGE_HOURS=$(( ( $(date +%s) - $(stat -c %Y "${PG_LATEST}") ) / 3600 ))

    if [[ ${PG_AGE_HOURS} -gt 25 ]]; then
        send_alert "PostgreSQL backup is ${PG_AGE_HOURS} hours old (threshold: 25h)" "critical"
        ((ERRORS++))
    else
        log "PostgreSQL backup OK (${PG_AGE_HOURS}h old): $(basename ${PG_LATEST})"
    fi

    # Verify integrity
    if ! gunzip -t "${PG_LATEST}" 2>/dev/null; then
        send_alert "PostgreSQL backup is corrupted: $(basename ${PG_LATEST})" "critical"
        ((ERRORS++))
    fi
fi

# Check Redis backups
log "Checking Redis backups..."
REDIS_LATEST=$(find "${BACKUP_DIR}/redis" -name "redis_*" -type f -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)

if [[ -z "${REDIS_LATEST}" ]]; then
    send_alert "No Redis backup found!" "warning"
    # Not critical - rate limits can regenerate
else
    REDIS_AGE_HOURS=$(( ( $(date +%s) - $(stat -c %Y "${REDIS_LATEST}") ) / 3600 ))

    if [[ ${REDIS_AGE_HOURS} -gt 25 ]]; then
        send_alert "Redis backup is ${REDIS_AGE_HOURS} hours old (threshold: 25h)" "warning"
    else
        log "Redis backup OK (${REDIS_AGE_HOURS}h old): $(basename ${REDIS_LATEST})"
    fi
fi

# Check S3 sync (if configured)
if [[ -n "${S3_BUCKET:-}" ]]; then
    log "Checking S3 backups..."

    S3_PG_COUNT=$(aws s3 ls "s3://${S3_BUCKET}/postgres/" --recursive | wc -l)
    S3_REDIS_COUNT=$(aws s3 ls "s3://${S3_BUCKET}/redis/" --recursive | wc -l)

    log "S3 PostgreSQL backups: ${S3_PG_COUNT}"
    log "S3 Redis backups: ${S3_REDIS_COUNT}"

    if [[ ${S3_PG_COUNT} -eq 0 ]]; then
        send_alert "No PostgreSQL backups in S3!" "critical"
        ((ERRORS++))
    fi
fi

# Summary
if [[ ${ERRORS} -eq 0 ]]; then
    log "All backup checks passed"
    exit 0
else
    error "${ERRORS} backup check(s) failed"
    exit 1
fi
```

### Kubernetes CronJobs

#### PostgreSQL Backup CronJob

```yaml
# deploy/backup/kubernetes/cronjob-postgres.yaml

apiVersion: batch/v1
kind: CronJob
metadata:
  name: backup-postgres
  namespace: faucet
spec:
  schedule: "0 */6 * * *"  # Every 6 hours
  concurrencyPolicy: Forbid
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 3
  jobTemplate:
    spec:
      activeDeadlineSeconds: 1800  # 30 minutes max
      backoffLimit: 2
      template:
        spec:
          restartPolicy: OnFailure
          serviceAccountName: backup-sa

          containers:
            - name: backup
              image: postgres:16-alpine
              command: ["/scripts/backup-postgres.sh"]

              env:
                - name: DATABASE_URL
                  valueFrom:
                    secretKeyRef:
                      name: faucet-secrets
                      key: DATABASE_URL
                - name: S3_BUCKET
                  value: "faucet-backups-prod"
                - name: RETENTION_DAYS
                  value: "7"
                - name: BACKUP_DIR
                  value: "/backups/postgres"

              envFrom:
                - secretRef:
                    name: aws-credentials

              volumeMounts:
                - name: scripts
                  mountPath: /scripts
                - name: backups
                  mountPath: /backups

              resources:
                requests:
                  cpu: "100m"
                  memory: "256Mi"
                limits:
                  cpu: "500m"
                  memory: "512Mi"

          volumes:
            - name: scripts
              configMap:
                name: backup-scripts
                defaultMode: 0755
            - name: backups
              persistentVolumeClaim:
                claimName: backup-storage
```

#### Backup Verification CronJob

```yaml
# deploy/backup/kubernetes/cronjob-verify.yaml

apiVersion: batch/v1
kind: CronJob
metadata:
  name: verify-backups
  namespace: faucet
spec:
  schedule: "0 8 * * *"  # Daily at 8 AM
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      activeDeadlineSeconds: 600
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: verify
              image: amazon/aws-cli:latest
              command: ["/scripts/verify-backup.sh"]

              env:
                - name: BACKUP_DIR
                  value: "/backups"
                - name: S3_BUCKET
                  value: "faucet-backups-prod"
                - name: ALERT_WEBHOOK
                  valueFrom:
                    secretKeyRef:
                      name: alerting-secrets
                      key: SLACK_WEBHOOK

              envFrom:
                - secretRef:
                    name: aws-credentials

              volumeMounts:
                - name: scripts
                  mountPath: /scripts
                - name: backups
                  mountPath: /backups

          volumes:
            - name: scripts
              configMap:
                name: backup-scripts
                defaultMode: 0755
            - name: backups
              persistentVolumeClaim:
                claimName: backup-storage
```

#### Backup Scripts ConfigMap

```yaml
# deploy/backup/kubernetes/configmap-scripts.yaml

apiVersion: v1
kind: ConfigMap
metadata:
  name: backup-scripts
  namespace: faucet
data:
  backup-postgres.sh: |
    #!/bin/bash
    # Contents of backup-postgres.sh

  restore-postgres.sh: |
    #!/bin/bash
    # Contents of restore-postgres.sh

  backup-redis.sh: |
    #!/bin/bash
    # Contents of backup-redis.sh

  verify-backup.sh: |
    #!/bin/bash
    # Contents of verify-backup.sh
```

### S3 Lifecycle Policy

```json
{
  "Rules": [
    {
      "ID": "DailyBackupRetention",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "postgres/daily/"
      },
      "Expiration": {
        "Days": 7
      }
    },
    {
      "ID": "WeeklyBackupRetention",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "postgres/weekly/"
      },
      "Expiration": {
        "Days": 30
      }
    },
    {
      "ID": "MonthlyBackupRetention",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "postgres/monthly/"
      },
      "Transitions": [
        {
          "Days": 30,
          "StorageClass": "GLACIER"
        }
      ],
      "Expiration": {
        "Days": 365
      }
    },
    {
      "ID": "RedisBackupRetention",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "redis/"
      },
      "Expiration": {
        "Days": 7
      }
    }
  ]
}
```

## Disaster Recovery Procedures

### Scenario 1: PostgreSQL Corruption

```bash
# 1. Identify issue
kubectl logs -l app=faucet | grep -i "database"

# 2. Stop application
kubectl scale deployment faucet --replicas=0

# 3. List available backups
aws s3 ls s3://faucet-backups-prod/postgres/daily/ --recursive

# 4. Restore from latest backup
kubectl run restore --rm -it --image=postgres:16 \
    --env="DATABASE_URL=${DATABASE_URL}" \
    --overrides='{"spec":{"volumes":[{"name":"scripts","configMap":{"name":"backup-scripts"}}]}}' \
    -- /scripts/restore-postgres.sh daily/faucet_20240101_120000.sql.gz --from-s3

# 5. Verify data
kubectl run verify --rm -it --image=postgres:16 \
    --env="DATABASE_URL=${DATABASE_URL}" \
    -- psql -c "SELECT COUNT(*) FROM claims;"

# 6. Restart application
kubectl scale deployment faucet --replicas=2

# 7. Verify health
kubectl rollout status deployment/faucet
curl https://faucet.qaspa.io/health
```

### Scenario 2: Complete Cluster Loss

```bash
# 1. Create new cluster (Terraform/eksctl/etc)
terraform apply -target=module.eks

# 2. Restore secrets from vault
kubectl apply -f external-secrets.yaml

# 3. Deploy PostgreSQL/Redis
helm install postgresql bitnami/postgresql -f values-prod.yaml
helm install redis bitnami/redis -f values-prod.yaml

# 4. Restore PostgreSQL backup
export DATABASE_URL=$(kubectl get secret faucet-secrets -o jsonpath='{.data.DATABASE_URL}' | base64 -d)
./restore-postgres.sh daily/faucet_20240101_120000.sql.gz --from-s3

# 5. Deploy application
kubectl apply -k deploy/kubernetes/overlays/production

# 6. Update DNS (if cluster IP changed)
aws route53 change-resource-record-sets ...

# 7. Verify
curl https://faucet.qaspa.io/health
```

### Scenario 3: Redis Data Loss

```bash
# Redis data loss is less critical since:
# - Rate limits will regenerate on first request
# - Whitelist can be re-added via Admin API

# 1. Restore whitelist from backup (if needed)
./restore-redis.sh redis_20240101_120000.json.gz --from-s3

# 2. Or re-add via Admin API
curl -X POST https://faucet.qaspa.io/admin/whitelist \
    -H "Authorization: Bearer ${ADMIN_TOKEN}" \
    -d '{"type": "ip", "value": "10.0.0.1", "reason": "internal"}'
```

## Файлы для создания

### Scripts
1. `deploy/backup/scripts/backup-postgres.sh`
2. `deploy/backup/scripts/restore-postgres.sh`
3. `deploy/backup/scripts/backup-redis.sh`
4. `deploy/backup/scripts/restore-redis.sh`
5. `deploy/backup/scripts/verify-backup.sh`

### Kubernetes
6. `deploy/backup/kubernetes/cronjob-postgres.yaml`
7. `deploy/backup/kubernetes/cronjob-redis.yaml`
8. `deploy/backup/kubernetes/cronjob-verify.yaml`
9. `deploy/backup/kubernetes/configmap-scripts.yaml`
10. `deploy/backup/kubernetes/pvc-backup.yaml`

### Documentation
11. `docs/disaster-recovery.md`

## Тонкие моменты и edge cases

### 1. pg_dump Lock Contention

```bash
# pg_dump берёт ACCESS SHARE lock - не блокирует writes
# Но длительный pg_dump может удерживать версии строк (bloat)

# Решение: установить statement_timeout
pg_dump --lock-timeout=60000 ...  # 60 секунд max wait

# Для больших баз использовать pg_dump --jobs=4 с --format=directory
```

### 2. Point-in-Time Recovery (PITR)

```bash
# Для PITR нужен WAL архiving
# В postgresql.conf:
archive_mode = on
archive_command = 'aws s3 cp %p s3://faucet-backups/wal/%f'

# Восстановление до конкретного момента:
# recovery.conf:
restore_command = 'aws s3 cp s3://faucet-backups/wal/%f %p'
recovery_target_time = '2024-01-15 14:30:00'
```

### 3. Backup Encryption

```bash
# Шифрование при backup
pg_dump | gzip | gpg --encrypt --recipient backup@qaspa.io > backup.sql.gz.gpg

# S3 server-side encryption
aws s3 cp backup.sql.gz s3://bucket/ --sse aws:kms --sse-kms-key-id alias/backup-key

# Decrypt при restore
gpg --decrypt backup.sql.gz.gpg | gunzip | psql
```

### 4. Cross-Region Replication

```bash
# S3 Cross-Region Replication для DR
aws s3api put-bucket-replication --bucket faucet-backups-prod \
    --replication-configuration '{
        "Role": "arn:aws:iam::123456789:role/s3-replication",
        "Rules": [{
            "Status": "Enabled",
            "Priority": 1,
            "Destination": {
                "Bucket": "arn:aws:s3:::faucet-backups-dr-region"
            }
        }]
    }'
```

### 5. Backup Monitoring

```yaml
# Prometheus rules для мониторинга backups
groups:
  - name: backup-alerts
    rules:
      - alert: PostgresBackupMissing
        expr: time() - backup_postgres_last_success_timestamp > 25 * 3600
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "PostgreSQL backup is older than 25 hours"

      - alert: PostgresBackupFailed
        expr: backup_postgres_last_status != 1
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "PostgreSQL backup failed"
```

### 6. Large Database Optimization

```bash
# Для больших баз (>10GB):

# 1. Параллельный dump
pg_dump --jobs=4 --format=directory --file=/backups/faucet_dir

# 2. Параллельный restore
pg_restore --jobs=4 --dbname=faucet /backups/faucet_dir

# 3. Инкрементальные backups с pgBackRest
pgbackrest --stanza=faucet backup --type=incr
```

### 7. Testing Restores

```bash
# Регулярное тестирование restore (monthly)
# 1. Создать тестовую БД
createdb faucet_restore_test

# 2. Restore в тестовую БД
gunzip -c backup.sql.gz | psql faucet_restore_test

# 3. Валидация
psql faucet_restore_test -c "SELECT COUNT(*) FROM claims;"

# 4. Cleanup
dropdb faucet_restore_test
```

## Тестирование

### Local Testing

```bash
# 1. Start local environment
docker-compose up -d postgres redis

# 2. Create test data
psql -c "INSERT INTO claims (address, amount, status) VALUES ('test', 100, 'confirmed');"

# 3. Run backup
./backup-postgres.sh

# 4. Verify backup
gunzip -c /backups/postgres/faucet_*.sql.gz | grep "INSERT INTO claims"

# 5. Test restore
./restore-postgres.sh faucet_20240101_120000.sql.gz --dry-run
```

### Integration Testing

```bash
# Automated restore test in CI
- name: Test backup restore
  run: |
    # Create backup
    ./backup-postgres.sh

    # Drop and recreate database
    dropdb faucet && createdb faucet

    # Restore
    BACKUP=$(ls -t /backups/postgres/*.sql.gz | head -1)
    ./restore-postgres.sh $(basename $BACKUP)

    # Verify
    COUNT=$(psql -t -c "SELECT COUNT(*) FROM claims;")
    if [ "$COUNT" -lt 1 ]; then exit 1; fi
```

## Критерии готовности

- [ ] Backup scripts работают без ошибок
- [ ] CronJobs запускаются по расписанию
- [ ] Backups загружаются в S3
- [ ] Retention policy применяется
- [ ] Verification проходит ежедневно
- [ ] Restore протестирован вручную
- [ ] DR procedure задокументирована
- [ ] Alerting настроен для failed backups
- [ ] Encryption настроен (at rest + in transit)
- [ ] Cross-region replication (опционально)

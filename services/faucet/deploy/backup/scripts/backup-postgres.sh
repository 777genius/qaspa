#!/bin/bash
# PostgreSQL Backup Script for Qaspa Faucet
# Creates compressed SQL dumps with optional S3 upload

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
pg_dump \
    --format=plain \
    --no-owner \
    --no-acl \
    --clean \
    --if-exists \
    --lock-timeout=60000 \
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

# Output backup metadata (JSON format for parsing)
cat << EOF
{
  "status": "success",
  "timestamp": "$(date -Iseconds)",
  "file": "${BACKUP_FILE}",
  "size": "${BACKUP_SIZE}",
  "database": "${PGDATABASE}",
  "s3_uploaded": $([ -n "${S3_BUCKET}" ] && echo "true" || echo "false")
}
EOF

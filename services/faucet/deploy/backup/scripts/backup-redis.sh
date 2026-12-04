#!/bin/bash
# Redis Backup Script for Qaspa Faucet
# Exports Redis data with optional S3 upload

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups/redis}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
S3_BUCKET="${S3_BUCKET:-}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="redis_${TIMESTAMP}"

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
${REDIS_CLI} BGSAVE 2>/dev/null

# Wait for BGSAVE to complete (max 60 seconds)
log "Waiting for BGSAVE to complete..."
WAIT_COUNT=0
while [[ ${WAIT_COUNT} -lt 60 ]]; do
    BGSAVE_STATUS=$(${REDIS_CLI} INFO persistence 2>/dev/null | grep rdb_bgsave_in_progress | cut -d: -f2 | tr -d '\r')
    if [[ "${BGSAVE_STATUS}" == "0" ]]; then
        break
    fi
    sleep 1
    ((WAIT_COUNT++))
done

log "BGSAVE completed"

# Export keys as JSON (works for remote Redis)
log "Exporting keys to JSON..."
OUTPUT_FILE="${BACKUP_DIR}/${BACKUP_FILE}.json"

echo "[" > "${OUTPUT_FILE}"
FIRST=true

${REDIS_CLI} -n ${REDIS_DB} --scan --pattern "*" 2>/dev/null | while read -r key; do
    if [[ -z "${key}" ]]; then continue; fi

    TYPE=$(${REDIS_CLI} -n ${REDIS_DB} TYPE "${key}" 2>/dev/null | tail -1)
    TTL=$(${REDIS_CLI} -n ${REDIS_DB} TTL "${key}" 2>/dev/null | tail -1)

    # NOTE: For hash/set/list/zset types, values are base64 encoded to handle
    # special characters (commas, newlines, quotes) safely
    case ${TYPE} in
        string)
            VALUE=$(${REDIS_CLI} -n ${REDIS_DB} GET "${key}" 2>/dev/null | tail -1)
            # Escape JSON special characters for string type
            VALUE=$(echo "${VALUE}" | sed 's/\\/\\\\/g; s/"/\\"/g; s/	/\\t/g')
            ENCODING="plain"
            ;;
        hash)
            # Store as JSON array of [field, value, field, value, ...]
            RAW_VALUE=$(${REDIS_CLI} -n ${REDIS_DB} HGETALL "${key}" 2>/dev/null)
            VALUE=$(echo -n "${RAW_VALUE}" | base64 | tr -d '\n')
            ENCODING="base64"
            ;;
        set)
            # Store as base64-encoded newline-separated values
            RAW_VALUE=$(${REDIS_CLI} -n ${REDIS_DB} SMEMBERS "${key}" 2>/dev/null)
            VALUE=$(echo -n "${RAW_VALUE}" | base64 | tr -d '\n')
            ENCODING="base64"
            ;;
        list)
            # Store as base64-encoded newline-separated values
            RAW_VALUE=$(${REDIS_CLI} -n ${REDIS_DB} LRANGE "${key}" 0 -1 2>/dev/null)
            VALUE=$(echo -n "${RAW_VALUE}" | base64 | tr -d '\n')
            ENCODING="base64"
            ;;
        zset)
            # Store as base64-encoded: member1\nscore1\nmember2\nscore2...
            RAW_VALUE=$(${REDIS_CLI} -n ${REDIS_DB} ZRANGE "${key}" 0 -1 WITHSCORES 2>/dev/null)
            VALUE=$(echo -n "${RAW_VALUE}" | base64 | tr -d '\n')
            ENCODING="base64"
            ;;
        *)
            continue
            ;;
    esac

    if [[ "${FIRST}" == "true" ]]; then
        FIRST=false
    else
        echo "," >> "${OUTPUT_FILE}"
    fi

    # Escape key for JSON
    ESCAPED_KEY=$(echo "${key}" | sed 's/\\/\\\\/g; s/"/\\"/g')
    # For plain encoding, escape value; for base64, value is already safe
    if [[ "${ENCODING}" == "plain" ]]; then
        ESCAPED_VALUE=$(echo "${VALUE}" | sed 's/\\/\\\\/g; s/"/\\"/g; s/	/\\t/g' | tr -d '\n\r')
    else
        ESCAPED_VALUE="${VALUE}"
    fi
    echo "{\"key\":\"${ESCAPED_KEY}\",\"type\":\"${TYPE}\",\"ttl\":${TTL},\"encoding\":\"${ENCODING}\",\"value\":\"${ESCAPED_VALUE}\"}" >> "${OUTPUT_FILE}"
done

echo "]" >> "${OUTPUT_FILE}"

# Compress
gzip "${OUTPUT_FILE}"
BACKUP_FILE="${BACKUP_FILE}.json.gz"

BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_FILE}" | cut -f1)
log "Backup created: ${BACKUP_FILE} (${BACKUP_SIZE})"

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

BACKUP_COUNT=$(find "${BACKUP_DIR}" -name "redis_*" | wc -l)
log "Redis backup complete. Total local backups: ${BACKUP_COUNT}"

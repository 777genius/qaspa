#!/bin/bash
# PostgreSQL Restore Script for Qaspa Faucet
# Restores from local or S3 backup with safety checks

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
    # NOTE: Using psql variable binding to prevent SQL injection
    log "Terminating existing connections..."
    psql -v db_name="${PGDATABASE}" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'db_name' AND pid <> pg_backend_pid();" || true

    # Restore
    gunzip -c "${BACKUP_FILE}" | psql --single-transaction

    log "Restore completed successfully"
fi

# Verify restore
if [[ "${DRY_RUN}" == "false" ]]; then
    log "Verifying restore..."

    # Check table counts
    CLAIMS_COUNT=$(psql -t -c "SELECT COUNT(*) FROM claims;" 2>/dev/null || echo "N/A")
    AUDIT_COUNT=$(psql -t -c "SELECT COUNT(*) FROM audit_log;" 2>/dev/null || echo "N/A")

    log "Verification results:"
    log "  Claims: ${CLAIMS_COUNT} records"
    log "  Audit log: ${AUDIT_COUNT} records"
fi

log "Restore process complete"

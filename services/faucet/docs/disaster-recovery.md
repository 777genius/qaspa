# Disaster Recovery Guide

## Overview

This document describes the disaster recovery procedures for the Qaspa Faucet application.

## Recovery Objectives

| Metric | Target | Notes |
|--------|--------|-------|
| **RPO** (Recovery Point Objective) | 6 hours | PostgreSQL backup frequency |
| **RTO** (Recovery Time Objective) | 4 hours | Full recovery time |
| **Partial RTO** | 1 hour | Database-only recovery |

## Backup Schedule

| Component | Frequency | Retention |
|-----------|-----------|-----------|
| PostgreSQL | Every 6 hours | 7 days (local), 365 days (S3) |
| Redis | Daily at 2 AM | 7 days |
| Verification | Daily at 8 AM | - |

## Disaster Scenarios

### Scenario 1: PostgreSQL Data Corruption

**Symptoms:**
- Application errors with database queries
- Data inconsistency reports
- `pg_dump` failures

**Recovery Steps:**

```bash
# 1. Stop the application
kubectl scale deployment faucet --replicas=0 -n qaspa-faucet

# 2. List available backups
aws s3 ls s3://faucet-backups-prod/postgres/daily/ --recursive | tail -10

# 3. Download the latest backup
aws s3 cp s3://faucet-backups-prod/postgres/daily/faucet_20240101_120000.sql.gz /tmp/

# 4. Connect to database pod or run restore job
kubectl run restore --rm -it --image=postgres:16-alpine \
    --env="DATABASE_URL=$(kubectl get secret faucet-secrets -o jsonpath='{.data.DATABASE_URL}' -n qaspa-faucet | base64 -d)" \
    --command -- /bin/sh

# Inside the pod:
gunzip -c /tmp/faucet_20240101_120000.sql.gz | psql

# 5. Verify restoration
psql -c "SELECT COUNT(*) FROM claims;"
psql -c "SELECT COUNT(*) FROM audit_log;"

# 6. Restart application
kubectl scale deployment faucet --replicas=2 -n qaspa-faucet

# 7. Verify health
kubectl rollout status deployment/faucet -n qaspa-faucet
curl https://faucet.qaspa.org/health
```

### Scenario 2: Complete Cluster Loss

**Symptoms:**
- Kubernetes cluster unreachable
- All pods terminated
- Infrastructure failure

**Recovery Steps:**

```bash
# 1. Provision new cluster (Terraform/eksctl/etc)
terraform apply -target=module.eks

# 2. Configure kubectl
aws eks update-kubeconfig --name faucet-cluster

# 3. Apply namespace and secrets
kubectl apply -f deploy/k8s/base/namespace.yaml
kubectl apply -f external-secrets.yaml  # or restore secrets manually

# 4. Deploy PostgreSQL and Redis
helm install postgresql bitnami/postgresql -n qaspa-faucet -f values-prod.yaml
helm install redis bitnami/redis -n qaspa-faucet -f values-prod.yaml

# 5. Wait for databases to be ready
kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=postgresql -n qaspa-faucet --timeout=300s

# 6. Restore PostgreSQL backup
./deploy/backup/scripts/restore-postgres.sh daily/faucet_latest.sql.gz --from-s3

# 7. Deploy application
kubectl apply -k deploy/k8s/overlays/production

# 8. Update DNS if needed
aws route53 change-resource-record-sets ...

# 9. Verify
curl https://faucet.qaspa.org/health
curl https://faucet.qaspa.org/ready
```

### Scenario 3: Redis Data Loss

**Impact:** Low - Redis contains non-critical data that can regenerate.

**What's stored in Redis:**
- Rate limit counters (auto-regenerate on first request)
- IP/Address whitelist (can be restored from backup or re-added via Admin API)

**Recovery Steps:**

```bash
# Option A: Restore from backup
./deploy/backup/scripts/restore-redis.sh redis_20240101_020000.json.gz --from-s3

# Option B: Re-add whitelist entries via Admin API
curl -X POST https://faucet.qaspa.org/admin/whitelist \
    -H "Authorization: Bearer ${ADMIN_TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{"entry_type": "ip", "value": "10.0.0.1", "reason": "internal service"}'
```

### Scenario 4: Secret Compromise

**Symptoms:**
- Unauthorized claims
- Unusual activity in audit logs
- Wallet balance discrepancy

**Recovery Steps:**

```bash
# 1. IMMEDIATE: Disable affected network
curl -X POST https://faucet.qaspa.org/admin/networks/testnet/disable \
    -H "Authorization: Bearer ${ADMIN_TOKEN}"

# 2. Rotate compromised secrets
# Generate new private key for faucet wallet
# Update Kubernetes secrets

kubectl create secret generic faucet-secrets \
    --from-literal=NETWORK_PRIVATE_KEY="new-key" \
    --dry-run=client -o yaml | kubectl apply -f -

# 3. Restart pods to pick up new secrets
kubectl rollout restart deployment/faucet -n qaspa-faucet

# 4. Rotate Admin API token
kubectl patch secret faucet-secrets -n qaspa-faucet \
    --type='json' -p='[{"op": "replace", "path": "/data/ADMIN_TOKEN", "value": "'$(echo -n "new-token" | base64)'"}]'

# 5. Review audit logs
kubectl logs -l app.kubernetes.io/name=qaspa-faucet -n qaspa-faucet | grep -i "claim"

# 6. Re-enable network
curl -X POST https://faucet.qaspa.org/admin/networks/testnet/enable \
    -H "Authorization: Bearer ${NEW_ADMIN_TOKEN}"
```

## Backup Verification

Backups are automatically verified daily at 8 AM. Manual verification:

```bash
# Check backup CronJob status
kubectl get cronjobs -n qaspa-faucet

# View recent backup job logs
kubectl logs job/backup-postgres-xxxxx -n qaspa-faucet

# Run manual verification
kubectl create job --from=cronjob/verify-backups verify-manual -n qaspa-faucet
kubectl logs job/verify-manual -n qaspa-faucet -f
```

## Testing Recovery

Regular recovery testing should be performed:

### Monthly: PostgreSQL Restore Test

```bash
# Create test database
kubectl run test-db --rm -it --image=postgres:16-alpine -- createdb faucet_restore_test

# Restore latest backup to test database
PGDATABASE=faucet_restore_test ./restore-postgres.sh latest.sql.gz --dry-run

# Verify and cleanup
psql faucet_restore_test -c "SELECT COUNT(*) FROM claims;"
dropdb faucet_restore_test
```

### Quarterly: Full DR Drill

1. Create isolated test environment
2. Restore from production backups
3. Verify all functionality
4. Document any issues found
5. Update procedures as needed

## Contacts

| Role | Contact |
|------|---------|
| On-call Engineer | #ops-oncall Slack |
| Database Admin | #database Slack |
| Security Team | security@qaspa.org |

## Runbook Checklist

- [ ] Identify the failure scenario
- [ ] Notify stakeholders via Slack
- [ ] Stop the application if data integrity is at risk
- [ ] Identify the appropriate recovery procedure
- [ ] Restore from the most recent verified backup
- [ ] Verify data integrity post-restore
- [ ] Restart the application
- [ ] Verify health and readiness endpoints
- [ ] Monitor for errors in the first 30 minutes
- [ ] Document the incident

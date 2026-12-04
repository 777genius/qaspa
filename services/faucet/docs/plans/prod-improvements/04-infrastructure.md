# Итерация 4: Docker & Kubernetes Infrastructure

## Цель

Создать production-ready контейнеризацию и Kubernetes манифесты:
- Multi-stage Dockerfile с минимальным образом
- Docker Compose для локальной разработки
- Kubernetes Deployment, Service, ConfigMap, Secrets
- Horizontal Pod Autoscaler
- Ingress с TLS

## Текущее состояние

### Что есть
- Cargo.toml с правильными зависимостями
- Конфигурация через environment variables
- Health endpoints (после итерации 1)
- Metrics endpoint (после итерации 2)

### Чего нет
- Dockerfile
- docker-compose.yml
- Kubernetes манифесты
- CI/CD pipeline конфигурация

## Требования

### Docker

1. **Multi-stage build**
   - Builder stage с полным toolchain
   - Runtime stage с минимальным образом
   - Размер образа < 100MB

2. **Security**
   - Non-root user
   - Read-only filesystem (где возможно)
   - No shell в production образе
   - Минимум capabilities

3. **Performance**
   - Layer caching для зависимостей
   - .dockerignore для исключения ненужного

### Kubernetes

1. **Workloads**
   - Deployment с rolling updates
   - HorizontalPodAutoscaler
   - PodDisruptionBudget

2. **Networking**
   - Service (ClusterIP)
   - Ingress с TLS termination
   - NetworkPolicy (опционально)

3. **Configuration**
   - ConfigMap для non-sensitive config
   - Secret для credentials
   - External Secrets Operator integration

4. **Observability**
   - ServiceMonitor для Prometheus
   - Proper probe configuration

## Архитектура решения

### Структура файлов

```
deploy/
├── docker/
│   ├── Dockerfile
│   ├── Dockerfile.dev
│   └── .dockerignore
├── compose/
│   ├── docker-compose.yml
│   ├── docker-compose.dev.yml
│   └── docker-compose.prod.yml
└── kubernetes/
    ├── base/
    │   ├── kustomization.yaml
    │   ├── namespace.yaml
    │   ├── deployment.yaml
    │   ├── service.yaml
    │   ├── configmap.yaml
    │   ├── hpa.yaml
    │   └── pdb.yaml
    ├── overlays/
    │   ├── dev/
    │   │   ├── kustomization.yaml
    │   │   └── patches/
    │   ├── staging/
    │   │   ├── kustomization.yaml
    │   │   └── patches/
    │   └── production/
    │       ├── kustomization.yaml
    │       ├── patches/
    │       └── secrets/
    └── ingress/
        ├── ingress.yaml
        └── certificate.yaml
```

## Детальная реализация

### Dockerfile (Production)

```dockerfile
# deploy/docker/Dockerfile

# ============================================
# Stage 1: Build dependencies (cached layer)
# ============================================
FROM rust:1.75-slim-bookworm AS deps

WORKDIR /app

# Install build dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Create dummy project for dependency caching
RUN cargo new --bin faucet
WORKDIR /app/faucet

# Copy only dependency files
COPY Cargo.toml Cargo.lock ./
COPY entity/Cargo.toml ./entity/Cargo.toml
COPY migration/Cargo.toml ./migration/Cargo.toml

# Create dummy libs for workspace
RUN mkdir -p entity/src migration/src && \
    echo "fn main() {}" > entity/src/lib.rs && \
    echo "fn main() {}" > migration/src/lib.rs

# Build dependencies only (this layer is cached)
RUN cargo build --release && \
    rm -rf src target/release/faucet* target/release/deps/faucet*

# ============================================
# Stage 2: Build application
# ============================================
FROM deps AS builder

# Copy actual source code
COPY src ./src
COPY entity ./entity
COPY migration ./migration

# Build the application
RUN cargo build --release --locked

# Strip binary for smaller size
RUN strip target/release/faucet

# ============================================
# Stage 3: Runtime image
# ============================================
FROM debian:bookworm-slim AS runtime

# Install runtime dependencies only
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    libpq5 \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Create non-root user
RUN groupadd -r faucet && useradd -r -g faucet faucet

# Create app directory
WORKDIR /app

# Copy binary from builder
COPY --from=builder /app/faucet/target/release/faucet /app/faucet

# Set ownership
RUN chown -R faucet:faucet /app

# Switch to non-root user
USER faucet

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/app/faucet", "health"] || exit 1

# Run application
ENTRYPOINT ["/app/faucet"]
CMD ["serve"]
```

### Dockerfile (Development)

```dockerfile
# deploy/docker/Dockerfile.dev

FROM rust:1.75-bookworm

WORKDIR /app

# Install development tools
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    libpq-dev \
    postgresql-client \
    redis-tools \
    && rm -rf /var/lib/apt/lists/*

# Install cargo-watch for hot reload
RUN cargo install cargo-watch

# Copy source
COPY . .

# Build in debug mode
RUN cargo build

EXPOSE 8080

# Hot reload with cargo-watch
CMD ["cargo", "watch", "-x", "run"]
```

### .dockerignore

```gitignore
# deploy/docker/.dockerignore

# Build artifacts
target/
*.rs.bk

# IDE
.idea/
.vscode/
*.swp
*.swo

# Git
.git/
.gitignore

# Documentation
docs/
*.md
!README.md

# Tests (for production build)
tests/
**/test_*.rs

# CI/CD
.github/
.gitlab-ci.yml

# Local config
.env
.env.*
!.env.example

# Docker (avoid recursive copy)
deploy/
Dockerfile*
docker-compose*.yml

# Misc
*.log
*.tmp
.DS_Store
```

### Docker Compose (Development)

```yaml
# deploy/compose/docker-compose.yml

version: "3.9"

services:
  faucet:
    build:
      context: ../..
      dockerfile: deploy/docker/Dockerfile.dev
    ports:
      - "8080:8080"
    environment:
      - RUST_LOG=debug
      - DATABASE_URL=postgres://faucet:faucet@postgres:5432/faucet
      - REDIS_URL=redis://redis:6379
      - SERVER_HOST=0.0.0.0
      - SERVER_PORT=8080
    volumes:
      - ../../src:/app/src:ro
      - ../../Cargo.toml:/app/Cargo.toml:ro
      - ../../Cargo.lock:/app/Cargo.lock:ro
      - cargo-cache:/usr/local/cargo/registry
      - target-cache:/app/target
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
      POSTGRES_USER: faucet
      POSTGRES_PASSWORD: faucet
      POSTGRES_DB: faucet
    ports:
      - "5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U faucet"]
      interval: 5s
      timeout: 5s
      retries: 5
    networks:
      - faucet-network

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5
    command: redis-server --appendonly yes
    networks:
      - faucet-network

volumes:
  postgres-data:
  redis-data:
  cargo-cache:
  target-cache:

networks:
  faucet-network:
    driver: bridge
```

### Docker Compose (Production)

```yaml
# deploy/compose/docker-compose.prod.yml

version: "3.9"

services:
  faucet:
    image: ${REGISTRY:-ghcr.io}/qaspa/faucet:${VERSION:-latest}
    ports:
      - "8080:8080"
    environment:
      - RUST_LOG=info
      - DATABASE_URL=${DATABASE_URL}
      - REDIS_URL=${REDIS_URL}
      - SERVER_HOST=0.0.0.0
      - SERVER_PORT=8080
      - TURNSTILE_SECRET_KEY=${TURNSTILE_SECRET_KEY}
      - KASPA_TESTNET_PRIVATE_KEY=${KASPA_TESTNET_PRIVATE_KEY}
      - ADMIN_TOKEN=${ADMIN_TOKEN}
    deploy:
      replicas: 2
      restart_policy:
        condition: on-failure
        delay: 5s
        max_attempts: 3
      resources:
        limits:
          cpus: "1"
          memory: 512M
        reservations:
          cpus: "0.25"
          memory: 128M
      update_config:
        parallelism: 1
        delay: 10s
        failure_action: rollback
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8080/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 30s
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
    networks:
      - faucet-network
    read_only: true
    tmpfs:
      - /tmp

networks:
  faucet-network:
    external: true
```

### Kubernetes Base Manifests

#### Namespace

```yaml
# deploy/kubernetes/base/namespace.yaml

apiVersion: v1
kind: Namespace
metadata:
  name: faucet
  labels:
    app.kubernetes.io/name: faucet
    app.kubernetes.io/component: backend
```

#### ConfigMap

```yaml
# deploy/kubernetes/base/configmap.yaml

apiVersion: v1
kind: ConfigMap
metadata:
  name: faucet-config
  namespace: faucet
data:
  RUST_LOG: "info,faucet=debug"
  SERVER_HOST: "0.0.0.0"
  SERVER_PORT: "8080"

  # Rate limiting
  RATE_LIMIT_MAX_REQUESTS_PER_IP: "10"
  RATE_LIMIT_MAX_REQUESTS_PER_ADDRESS: "3"
  RATE_LIMIT_WINDOW_SECONDS: "3600"

  # Kaspa node endpoints (non-sensitive)
  KASPA_TESTNET_ENDPOINT: "grpc://kaspa-testnet:16210"

  # Payout amounts (in sompi)
  PAYOUT_TESTNET: "100000000"  # 1 KAS
```

#### Deployment

```yaml
# deploy/kubernetes/base/deployment.yaml

apiVersion: apps/v1
kind: Deployment
metadata:
  name: faucet
  namespace: faucet
  labels:
    app.kubernetes.io/name: faucet
    app.kubernetes.io/component: backend
spec:
  replicas: 2
  selector:
    matchLabels:
      app.kubernetes.io/name: faucet
  template:
    metadata:
      labels:
        app.kubernetes.io/name: faucet
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "8080"
        prometheus.io/path: "/metrics"
    spec:
      serviceAccountName: faucet
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        runAsGroup: 1000
        fsGroup: 1000
        seccompProfile:
          type: RuntimeDefault

      containers:
        - name: faucet
          image: ghcr.io/qaspa/faucet:latest
          imagePullPolicy: Always

          ports:
            - name: http
              containerPort: 8080
              protocol: TCP

          envFrom:
            - configMapRef:
                name: faucet-config
            - secretRef:
                name: faucet-secrets

          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "256Mi"

          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop:
                - ALL

          # Startup probe - allows slow startup
          startupProbe:
            httpGet:
              path: /health
              port: http
            failureThreshold: 30
            periodSeconds: 2

          # Liveness probe - restart if unhealthy
          livenessProbe:
            httpGet:
              path: /health
              port: http
            initialDelaySeconds: 0
            periodSeconds: 10
            timeoutSeconds: 5
            failureThreshold: 3

          # Readiness probe - remove from service if not ready
          readinessProbe:
            httpGet:
              path: /ready
              port: http
            initialDelaySeconds: 0
            periodSeconds: 5
            timeoutSeconds: 3
            failureThreshold: 2

          volumeMounts:
            - name: tmp
              mountPath: /tmp

      volumes:
        - name: tmp
          emptyDir: {}

      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                labelSelector:
                  matchLabels:
                    app.kubernetes.io/name: faucet
                topologyKey: kubernetes.io/hostname

      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels:
              app.kubernetes.io/name: faucet
```

#### Service

```yaml
# deploy/kubernetes/base/service.yaml

apiVersion: v1
kind: Service
metadata:
  name: faucet
  namespace: faucet
  labels:
    app.kubernetes.io/name: faucet
spec:
  type: ClusterIP
  ports:
    - name: http
      port: 80
      targetPort: http
      protocol: TCP
  selector:
    app.kubernetes.io/name: faucet
```

#### HorizontalPodAutoscaler

```yaml
# deploy/kubernetes/base/hpa.yaml

apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: faucet
  namespace: faucet
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: faucet
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 10
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 15
        - type: Pods
          value: 4
          periodSeconds: 15
      selectPolicy: Max
```

#### PodDisruptionBudget

```yaml
# deploy/kubernetes/base/pdb.yaml

apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: faucet
  namespace: faucet
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: faucet
```

#### ServiceAccount

```yaml
# deploy/kubernetes/base/serviceaccount.yaml

apiVersion: v1
kind: ServiceAccount
metadata:
  name: faucet
  namespace: faucet
  labels:
    app.kubernetes.io/name: faucet
automountServiceAccountToken: false
```

#### Kustomization (Base)

```yaml
# deploy/kubernetes/base/kustomization.yaml

apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

namespace: faucet

resources:
  - namespace.yaml
  - serviceaccount.yaml
  - configmap.yaml
  - deployment.yaml
  - service.yaml
  - hpa.yaml
  - pdb.yaml

commonLabels:
  app.kubernetes.io/name: faucet
  app.kubernetes.io/managed-by: kustomize

images:
  - name: ghcr.io/qaspa/faucet
    newTag: latest
```

### Kubernetes Overlays

#### Production Overlay

```yaml
# deploy/kubernetes/overlays/production/kustomization.yaml

apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

namespace: faucet-prod

resources:
  - ../../base
  - ingress.yaml
  - external-secret.yaml

namePrefix: prod-

patches:
  - path: patches/deployment-replicas.yaml
  - path: patches/deployment-resources.yaml
  - path: patches/hpa-production.yaml

configMapGenerator:
  - name: faucet-config
    behavior: merge
    literals:
      - RUST_LOG=info

images:
  - name: ghcr.io/qaspa/faucet
    newTag: v1.0.0  # Pin to specific version
```

```yaml
# deploy/kubernetes/overlays/production/patches/deployment-replicas.yaml

apiVersion: apps/v1
kind: Deployment
metadata:
  name: faucet
spec:
  replicas: 3
```

```yaml
# deploy/kubernetes/overlays/production/patches/deployment-resources.yaml

apiVersion: apps/v1
kind: Deployment
metadata:
  name: faucet
spec:
  template:
    spec:
      containers:
        - name: faucet
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              cpu: "1000m"
              memory: "512Mi"
```

```yaml
# deploy/kubernetes/overlays/production/patches/hpa-production.yaml

apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: faucet
spec:
  minReplicas: 3
  maxReplicas: 20
```

#### Ingress

```yaml
# deploy/kubernetes/overlays/production/ingress.yaml

apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: faucet
  namespace: faucet-prod
  annotations:
    kubernetes.io/ingress.class: nginx
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/rate-limit: "100"
    nginx.ingress.kubernetes.io/rate-limit-window: "1m"
    nginx.ingress.kubernetes.io/proxy-body-size: "64k"
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
spec:
  tls:
    - hosts:
        - faucet.qaspa.io
      secretName: faucet-tls
  rules:
    - host: faucet.qaspa.io
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: prod-faucet
                port:
                  number: 80
```

#### External Secrets (для секретов из Vault/AWS/etc)

```yaml
# deploy/kubernetes/overlays/production/external-secret.yaml

apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: faucet-secrets
  namespace: faucet-prod
spec:
  refreshInterval: 1h
  secretStoreRef:
    name: vault-backend
    kind: ClusterSecretStore
  target:
    name: faucet-secrets
    creationPolicy: Owner
  data:
    - secretKey: DATABASE_URL
      remoteRef:
        key: faucet/production
        property: database_url
    - secretKey: REDIS_URL
      remoteRef:
        key: faucet/production
        property: redis_url
    - secretKey: TURNSTILE_SECRET_KEY
      remoteRef:
        key: faucet/production
        property: turnstile_secret
    - secretKey: KASPA_TESTNET_PRIVATE_KEY
      remoteRef:
        key: faucet/production
        property: kaspa_private_key
    - secretKey: ADMIN_TOKEN
      remoteRef:
        key: faucet/production
        property: admin_token
```

### ServiceMonitor (для Prometheus Operator)

```yaml
# deploy/kubernetes/base/servicemonitor.yaml

apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: faucet
  namespace: faucet
  labels:
    app.kubernetes.io/name: faucet
spec:
  selector:
    matchLabels:
      app.kubernetes.io/name: faucet
  endpoints:
    - port: http
      path: /metrics
      interval: 30s
      scrapeTimeout: 10s
  namespaceSelector:
    matchNames:
      - faucet
```

## Файлы для создания

### Docker
1. `deploy/docker/Dockerfile`
2. `deploy/docker/Dockerfile.dev`
3. `deploy/docker/.dockerignore`

### Docker Compose
4. `deploy/compose/docker-compose.yml`
5. `deploy/compose/docker-compose.prod.yml`

### Kubernetes Base
6. `deploy/kubernetes/base/kustomization.yaml`
7. `deploy/kubernetes/base/namespace.yaml`
8. `deploy/kubernetes/base/serviceaccount.yaml`
9. `deploy/kubernetes/base/configmap.yaml`
10. `deploy/kubernetes/base/deployment.yaml`
11. `deploy/kubernetes/base/service.yaml`
12. `deploy/kubernetes/base/hpa.yaml`
13. `deploy/kubernetes/base/pdb.yaml`
14. `deploy/kubernetes/base/servicemonitor.yaml`

### Kubernetes Overlays
15. `deploy/kubernetes/overlays/production/kustomization.yaml`
16. `deploy/kubernetes/overlays/production/ingress.yaml`
17. `deploy/kubernetes/overlays/production/external-secret.yaml`
18. `deploy/kubernetes/overlays/production/patches/*.yaml`

## Тонкие моменты и edge cases

### 1. Dependency Caching в Docker

```dockerfile
# ПРОБЛЕМА: Каждое изменение кода перекомпилирует все зависимости

# РЕШЕНИЕ: Отдельный layer для зависимостей
# 1. Копируем только Cargo.toml/Cargo.lock
# 2. Создаём dummy src/main.rs
# 3. Собираем зависимости
# 4. Удаляем dummy и копируем реальный код
# 5. Собираем приложение

COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs
RUN cargo build --release
RUN rm -rf src target/release/deps/faucet*
COPY src ./src
RUN cargo build --release
```

### 2. Secrets в Kubernetes

```yaml
# НЕПРАВИЛЬНО: Хранить секреты в git
apiVersion: v1
kind: Secret
metadata:
  name: faucet-secrets
data:
  DATABASE_URL: cG9zdGdyZXM6Ly8uLi4=  # НЕ ДЕЛАТЬ ТАК!

# ПРАВИЛЬНО: External Secrets или Sealed Secrets
# External Secrets - синхронизация из Vault/AWS/GCP
# Sealed Secrets - шифрование с public key
```

### 3. Graceful Shutdown

```yaml
# Deployment должен давать время на завершение запросов
spec:
  template:
    spec:
      terminationGracePeriodSeconds: 30
      containers:
        - name: faucet
          lifecycle:
            preStop:
              exec:
                command: ["/bin/sh", "-c", "sleep 5"]
```

```rust
// В приложении - обработка SIGTERM
async fn shutdown_signal() {
    let ctrl_c = signal::ctrl_c();
    let terminate = signal::unix::signal(SignalKind::terminate());

    tokio::select! {
        _ = ctrl_c => info!("Received Ctrl+C"),
        _ = terminate => info!("Received SIGTERM"),
    }

    // Даём время завершить in-flight requests
    tokio::time::sleep(Duration::from_secs(5)).await;
}
```

### 4. Resource Limits

```yaml
# Слишком низкие limits = OOMKilled
# Слишком высокие = плохой bin-packing

# Рекомендация: начать с щедрых limits, затем уменьшать на основе метрик
resources:
  requests:
    cpu: "100m"      # Гарантированный минимум
    memory: "128Mi"
  limits:
    cpu: "500m"      # Burstable до этого значения
    memory: "256Mi"  # Hard limit, OOMKilled если превысить
```

### 5. Health Probes Timing

```yaml
# startup + liveness + readiness должны работать вместе

# Startup: для медленного старта (DB миграции, etc)
startupProbe:
  failureThreshold: 30
  periodSeconds: 2
  # = 60 секунд на старт

# Liveness: после startup, проверяем что процесс жив
livenessProbe:
  initialDelaySeconds: 0  # startup probe уже прошёл
  periodSeconds: 10
  failureThreshold: 3
  # = 30 секунд до restart

# Readiness: можем ли принимать трафик
readinessProbe:
  initialDelaySeconds: 0
  periodSeconds: 5
  failureThreshold: 2
  # = 10 секунд до удаления из Service
```

### 6. Pod Anti-Affinity

```yaml
# Распределить pods по разным нодам для HA
affinity:
  podAntiAffinity:
    # Hard: ОБЯЗАТЕЛЬНО на разных нодах (может не разместить pod)
    requiredDuringSchedulingIgnoredDuringExecution:
      - labelSelector:
          matchLabels:
            app: faucet
        topologyKey: kubernetes.io/hostname

    # Soft: ЖЕЛАТЕЛЬНО на разных нодах (разместит где может)
    preferredDuringSchedulingIgnoredDuringExecution:
      - weight: 100
        podAffinityTerm:
          labelSelector:
            matchLabels:
              app: faucet
          topologyKey: kubernetes.io/hostname
```

### 7. HPA Behavior

```yaml
# Быстрый scale-up, медленный scale-down
behavior:
  scaleDown:
    stabilizationWindowSeconds: 300  # 5 минут стабильности перед scale-down
    policies:
      - type: Percent
        value: 10  # Максимум 10% pods за раз
        periodSeconds: 60
  scaleUp:
    stabilizationWindowSeconds: 0  # Немедленный scale-up
    policies:
      - type: Percent
        value: 100
        periodSeconds: 15
```

### 8. Ingress Rate Limiting

```yaml
# Nginx Ingress rate limiting
annotations:
  nginx.ingress.kubernetes.io/limit-rps: "10"           # 10 req/sec per IP
  nginx.ingress.kubernetes.io/limit-connections: "5"    # 5 concurrent connections
  nginx.ingress.kubernetes.io/limit-whitelist: "10.0.0.0/8"  # Whitelist internal
```

### 9. Read-Only Filesystem

```yaml
# Безопасность: read-only root filesystem
securityContext:
  readOnlyRootFilesystem: true

# Но приложению может понадобиться /tmp
volumeMounts:
  - name: tmp
    mountPath: /tmp
volumes:
  - name: tmp
    emptyDir:
      sizeLimit: 100Mi
```

### 10. Multi-arch Images

```dockerfile
# Для ARM и x86
FROM --platform=$BUILDPLATFORM rust:1.75 AS builder
ARG TARGETPLATFORM
ARG BUILDPLATFORM

# Cross-compile
RUN case "$TARGETPLATFORM" in \
      "linux/arm64") TARGET="aarch64-unknown-linux-gnu" ;; \
      "linux/amd64") TARGET="x86_64-unknown-linux-gnu" ;; \
    esac && \
    rustup target add $TARGET && \
    cargo build --release --target $TARGET
```

## Тестирование

### Local Docker

```bash
# Build
docker build -t faucet:local -f deploy/docker/Dockerfile .

# Run with compose
docker-compose -f deploy/compose/docker-compose.yml up

# Test endpoints
curl http://localhost:8080/health
curl http://localhost:8080/ready
curl http://localhost:8080/metrics
```

### Kubernetes

```bash
# Apply with kustomize
kubectl apply -k deploy/kubernetes/overlays/staging

# Check deployment
kubectl -n faucet-staging get pods
kubectl -n faucet-staging describe deployment faucet

# Check probes
kubectl -n faucet-staging logs -l app.kubernetes.io/name=faucet

# Test service
kubectl -n faucet-staging port-forward svc/faucet 8080:80
curl http://localhost:8080/health

# Load test HPA
kubectl -n faucet-staging run load-test --rm -it --image=busybox -- \
  sh -c "while true; do wget -q -O- http://faucet/health; done"
```

## Критерии готовности

- [ ] Dockerfile собирается без ошибок
- [ ] Образ < 100MB
- [ ] docker-compose up работает локально
- [ ] Kubernetes manifests проходят kubeval/kubeconform
- [ ] HPA масштабирует при нагрузке
- [ ] Probes корректно определяют состояние
- [ ] Secrets не в git (External Secrets или sealed)
- [ ] ServiceMonitor скрейпит метрики
- [ ] Ingress терминирует TLS
- [ ] PDB защищает от недоступности

# Fix Plan: Iteration 7 - Presentation Layer

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Security | 3 | 4 | 2 | 0 |
| Validation | 1 | 2 | 2 | 1 |
| Error Handling | 1 | 2 | 1 | 0 |
| Middleware | 0 | 1 | 1 | 1 |
| **ИТОГО** | **5** | **9** | **6** | **2** |

---

## CRITICAL Fixes

### FIX-7.1: IP Spoofing vulnerability - X-Forwarded-For trusted

**Проблема:** X-Forwarded-For header принимается без проверки

**Файл:** `src/features/claim/presentation/extractors.rs`

**ДО:**
```rust
pub struct ClientIp(pub IpAddr);

#[async_trait]
impl<S> FromRequestParts<S> for ClientIp {
    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        // ОПАСНО: Доверяем X-Forwarded-For без проверки!
        if let Some(forwarded) = parts.headers.get("X-Forwarded-For") {
            if let Ok(value) = forwarded.to_str() {
                if let Some(ip) = value.split(',').next() {
                    if let Ok(addr) = ip.trim().parse() {
                        return Ok(ClientIp(addr));
                    }
                }
            }
        }

        // Fallback to connection IP
        // ...
    }
}
```

**ПОСЛЕ:**
```rust
use std::net::IpAddr;

/// Trusted proxy configuration
#[derive(Debug, Clone)]
pub struct TrustedProxies {
    /// List of trusted proxy IP ranges
    trusted_ranges: Vec<ipnetwork::IpNetwork>,
}

impl TrustedProxies {
    pub fn new(ranges: Vec<String>) -> Self {
        let trusted_ranges = ranges
            .iter()
            .filter_map(|s| s.parse().ok())
            .collect();

        Self { trusted_ranges }
    }

    /// Check if IP is a trusted proxy
    pub fn is_trusted(&self, ip: &IpAddr) -> bool {
        self.trusted_ranges.iter().any(|range| range.contains(*ip))
    }
}

pub struct ClientIp(pub IpAddr);

#[async_trait]
impl<S> FromRequestParts<S> for ClientIp
where
    S: Send + Sync,
{
    type Rejection = (StatusCode, &'static str);

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        // Get connection IP first
        let connect_info = parts.extensions
            .get::<ConnectInfo<SocketAddr>>()
            .ok_or((StatusCode::INTERNAL_SERVER_ERROR, "Missing connection info"))?;

        let connection_ip = connect_info.0.ip();

        // Get trusted proxies from state
        let trusted_proxies = parts.extensions
            .get::<TrustedProxies>()
            .cloned()
            .unwrap_or_else(|| TrustedProxies::new(vec![]));

        // Only trust X-Forwarded-For if request comes from trusted proxy
        if trusted_proxies.is_trusted(&connection_ip) {
            if let Some(forwarded) = parts.headers.get("X-Forwarded-For") {
                if let Ok(value) = forwarded.to_str() {
                    // X-Forwarded-For: client, proxy1, proxy2
                    // We want the rightmost untrusted IP
                    let ips: Vec<&str> = value.split(',').map(|s| s.trim()).collect();

                    for ip_str in ips.iter().rev() {
                        if let Ok(ip) = ip_str.parse::<IpAddr>() {
                            if !trusted_proxies.is_trusted(&ip) {
                                return Ok(ClientIp(ip));
                            }
                        }
                    }
                }
            }
        }

        // Use connection IP if not behind trusted proxy
        Ok(ClientIp(connection_ip))
    }
}
```

**Настройка в конфиге:**
```toml
[server]
# Trusted proxy IPs (e.g., load balancer, Cloudflare)
trusted_proxies = [
    "10.0.0.0/8",      # Internal network
    "172.16.0.0/12",   # Docker
    "192.168.0.0/16",  # Local network
    "173.245.48.0/20", # Cloudflare
    "103.21.244.0/22", # Cloudflare
    # ... more Cloudflare ranges
]
```

---

### FIX-7.2: CORS Allow Any Origin

**Проблема:** `allow_origin(Any)` разрешает запросы с любого домена

**Файл:** `src/api/router.rs`

**ДО:**
```rust
let cors = CorsLayer::new()
    .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
    .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION, header::ACCEPT])
    .allow_origin(Any)  // ← ОПАСНО!
    .max_age(Duration::from_secs(3600));
```

**ПОСЛЕ:**
```rust
use tower_http::cors::{AllowOrigin, CorsLayer};

fn build_cors_layer(config: &ServerConfig) -> CorsLayer {
    let allowed_origins = if config.cors_allow_any {
        // Only in development!
        tracing::warn!("CORS: Allowing any origin (development mode)");
        AllowOrigin::any()
    } else {
        let origins: Vec<HeaderValue> = config.cors_origins
            .iter()
            .filter_map(|s| s.parse().ok())
            .collect();

        if origins.is_empty() {
            tracing::warn!("CORS: No origins configured, using restrictive default");
            AllowOrigin::exact("https://faucet.qaspa.org".parse().unwrap())
        } else {
            AllowOrigin::list(origins)
        }
    };

    CorsLayer::new()
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([
            header::CONTENT_TYPE,
            header::AUTHORIZATION,
            header::ACCEPT,
            header::ORIGIN,
        ])
        .allow_origin(allowed_origins)
        .allow_credentials(false) // Важно для безопасности
        .max_age(Duration::from_secs(3600))
}
```

**Конфиг:**
```toml
[server]
# Production: specify allowed origins
cors_origins = [
    "https://faucet.qaspa.org",
    "https://testnet.qaspa.org",
]
# Development only!
cors_allow_any = false
```

---

### FIX-7.3: No HTTP-level rate limiting

**Проблема:** tower_governor не используется

**Файл:** `src/api/router.rs`

**Добавить middleware:**
```rust
use tower_governor::{
    governor::GovernorConfigBuilder,
    GovernorLayer,
    KeyExtractor,
    GovernorError,
};

/// Custom key extractor using client IP
#[derive(Clone)]
struct IpKeyExtractor;

impl KeyExtractor for IpKeyExtractor {
    type Key = IpAddr;
    type KeyExtractionError = &'static str;

    fn extract<T>(&self, req: &Request<T>) -> Result<Self::Key, Self::KeyExtractionError> {
        // Try to get IP from extensions (set by ClientIp extractor)
        req.extensions()
            .get::<ClientIp>()
            .map(|ip| ip.0)
            .ok_or("Failed to extract client IP")
    }

    fn key_name(&self, key: &Self::Key) -> Option<String> {
        Some(key.to_string())
    }
}

pub fn build_router(app_state: Arc<AppState>, config: &AppConfig) -> Router {
    // HTTP-level rate limiting
    let governor_conf = Arc::new(
        GovernorConfigBuilder::default()
            .key_extractor(IpKeyExtractor)
            .per_second(config.rate_limit.http_requests_per_second)
            .burst_size(config.rate_limit.http_burst_size)
            .use_headers() // Add rate limit headers
            .finish()
            .expect("Failed to build governor config"),
    );

    let governor_limiter = governor_conf.limiter().clone();

    // Start background task to clean up rate limit data
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(60)).await;
            governor_limiter.retain_recent();
        }
    });

    Router::new()
        .nest("/api/v1", api_v1)
        .layer(GovernorLayer {
            config: governor_conf,
        })
        // ... other layers
}
```

**Конфиг:**
```toml
[rate_limit]
# HTTP level (tower_governor)
http_requests_per_second = 10
http_burst_size = 30

# Application level (Redis)
claims_per_ip_per_day = 3
claims_per_address_per_day = 1
```

---

### FIX-7.4: Missing security headers

**Проблема:** Нет security headers (X-Frame-Options, HSTS, CSP)

**Файл:** `src/api/router.rs`

**Добавить middleware:**
```rust
use axum::middleware;
use axum::response::Response;

async fn add_security_headers<B>(request: Request<B>, next: Next<B>) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();

    // Prevent clickjacking
    headers.insert(
        "X-Frame-Options",
        "DENY".parse().unwrap(),
    );

    // Prevent MIME sniffing
    headers.insert(
        "X-Content-Type-Options",
        "nosniff".parse().unwrap(),
    );

    // XSS protection (legacy browsers)
    headers.insert(
        "X-XSS-Protection",
        "1; mode=block".parse().unwrap(),
    );

    // Referrer policy
    headers.insert(
        "Referrer-Policy",
        "strict-origin-when-cross-origin".parse().unwrap(),
    );

    // Content Security Policy (API - restrictive)
    headers.insert(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'".parse().unwrap(),
    );

    // HSTS (only for HTTPS)
    // Note: Should be set by reverse proxy in production
    // headers.insert(
    //     "Strict-Transport-Security",
    //     "max-age=31536000; includeSubDomains".parse().unwrap(),
    // );

    response
}

pub fn build_router(...) -> Router {
    Router::new()
        // ...
        .layer(middleware::from_fn(add_security_headers))
}
```

---

### FIX-7.5: Weak address validation in handler

**Проблема:** Адрес валидируется только на формат, не на network match

**Файл:** `src/features/claim/presentation/handlers.rs`

**ДО:**
```rust
pub async fn claim_funds(
    Path(network): Path<String>,
    Json(request): Json<ClaimRequest>,
) -> Result<Json<ClaimResponse>, ApiError> {
    // No validation that address matches network!
    let address = WalletAddress::new(request.address)?;
    // ...
}
```

**ПОСЛЕ:**
```rust
pub async fn claim_funds(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
    ClientIp(ip): ClientIp,
    Json(request): Json<ClaimRequest>,
) -> Result<Json<ApiResponse<ClaimResponse>>, ApiError> {
    // Validate network is enabled
    if !state.is_network_enabled(&network) {
        return Err(ApiError::bad_request(
            format!("Network '{}' is not enabled", network)
        ));
    }

    // Validate address format
    let address = WalletAddress::new(request.address.clone())
        .map_err(|e| ApiError::bad_request(format!("Invalid address: {}", e)))?;

    // Validate address matches network
    if !address.is_for_network(&network) {
        return Err(ApiError::bad_request(
            format!(
                "Address '{}' is not valid for network '{}'",
                request.address, network
            )
        ));
    }

    // Continue processing...
}
```

---

## HIGH Priority Fixes

### FIX-7.6: Empty captcha token allowed

**Проблема:** Пустой captcha token проходит валидацию

**Файл:** `src/features/claim/presentation/dto.rs`

**ДО:**
```rust
#[derive(Debug, Deserialize, Validate)]
pub struct ClaimRequest {
    #[validate(length(min = 1))]
    pub address: String,

    pub captcha_token: String, // ← Может быть пустым!

    // ...
}
```

**ПОСЛЕ:**
```rust
#[derive(Debug, Deserialize, Validate)]
pub struct ClaimRequest {
    #[validate(length(min = 20, max = 128, message = "Invalid address length"))]
    pub address: String,

    #[validate(length(min = 1, message = "Captcha token is required"))]
    #[validate(length(max = 2048, message = "Captcha token too long"))]
    pub captcha_token: String,

    #[serde(default)]
    pub idempotency_key: Option<String>,
}

// Custom validation
impl ClaimRequest {
    pub fn validate_all(&self) -> Result<(), ValidationErrors> {
        // Run derive validations
        self.validate()?;

        // Additional custom validations
        if self.captcha_token.trim().is_empty() {
            let mut errors = ValidationErrors::new();
            errors.add("captcha_token", ValidationError::new("captcha_token_empty"));
            return Err(errors);
        }

        Ok(())
    }
}
```

---

### FIX-7.7: Error messages leak internal details

**Проблема:** Ошибки раскрывают внутреннюю информацию

**Файл:** `src/shared/infrastructure/http/error.rs`

**ДО:**
```rust
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = json!({
            "error": self.message,
            "details": self.details, // ← Может содержать stack trace!
        });
        // ...
    }
}
```

**ПОСЛЕ:**
```rust
/// API error that is safe to expose to clients
#[derive(Debug)]
pub struct ApiError {
    status: StatusCode,
    code: &'static str,
    message: String,
    /// Internal details (never exposed to client)
    internal_details: Option<String>,
}

impl ApiError {
    pub fn internal_error(internal_msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            code: "INTERNAL_ERROR",
            message: "An internal error occurred".to_string(), // Generic message
            internal_details: Some(internal_msg.into()), // Logged but not exposed
        }
    }

    pub fn bad_request(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            code: "BAD_REQUEST",
            message: msg.into(),
            internal_details: None,
        }
    }

    pub fn rate_limited(retry_after: Option<Duration>) -> Self {
        Self {
            status: StatusCode::TOO_MANY_REQUESTS,
            code: "RATE_LIMITED",
            message: "Too many requests. Please try again later.".to_string(),
            internal_details: None,
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        // Log internal details but don't expose
        if let Some(details) = &self.internal_details {
            tracing::error!(
                status = %self.status,
                code = %self.code,
                internal_details = %details,
                "API error"
            );
        }

        let body = json!({
            "error": {
                "code": self.code,
                "message": self.message,
            }
        });

        (self.status, Json(body)).into_response()
    }
}
```

---

### FIX-7.8: Missing request timeout

**Проблема:** Запросы могут выполняться бесконечно

**Файл:** `src/api/router.rs`

```rust
use tower::timeout::TimeoutLayer;
use tower_http::timeout::RequestBodyTimeoutLayer;

pub fn build_router(...) -> Router {
    Router::new()
        // ...
        // Request body timeout (for large uploads)
        .layer(RequestBodyTimeoutLayer::new(Duration::from_secs(30)))
        // Overall request timeout
        .layer(TimeoutLayer::new(Duration::from_secs(60)))
}
```

---

### FIX-7.9: Add request body size limit

**Файл:** `src/api/router.rs`

```rust
use axum::extract::DefaultBodyLimit;
use tower_http::limit::RequestBodyLimitLayer;

pub fn build_router(...) -> Router {
    Router::new()
        // ...
        // Limit request body size (1MB)
        .layer(DefaultBodyLimit::max(1024 * 1024))
        .layer(RequestBodyLimitLayer::new(1024 * 1024))
}
```

---

### FIX-7.10: Add request ID to all responses

**Файл:** `src/api/router.rs`

**Уже частично реализовано, но добавить в response:**
```rust
async fn add_request_id<B>(
    request: Request<B>,
    next: Next<B>,
) -> Response {
    let request_id = request
        .headers()
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string())
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    let mut response = next.run(request).await;

    response.headers_mut().insert(
        "x-request-id",
        request_id.parse().unwrap(),
    );

    response
}
```

---

### FIX-7.11: Unify error response format

**Файл:** `src/shared/infrastructure/http/error.rs`

```rust
/// Unified API response wrapper
#[derive(Debug, Serialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ErrorDetails>,
    pub request_id: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct ErrorDetails {
    pub code: String,
    pub message: String,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn success(data: T, request_id: String) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            request_id,
            timestamp: Utc::now(),
        }
    }

    pub fn error(code: &str, message: &str, request_id: String) -> ApiResponse<()> {
        ApiResponse {
            success: false,
            data: None,
            error: Some(ErrorDetails {
                code: code.to_string(),
                message: message.to_string(),
            }),
            request_id,
            timestamp: Utc::now(),
        }
    }
}
```

---

### FIX-7.12: Add OpenAPI documentation

**Файл:** `src/api/openapi.rs`

```rust
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

#[derive(OpenApi)]
#[openapi(
    paths(
        crate::features::claim::presentation::handlers::claim_funds,
        crate::features::status::presentation::handlers::get_status,
        crate::features::health::presentation::handlers::health_check,
    ),
    components(
        schemas(ClaimRequest, ClaimResponse, StatusResponse, ApiError)
    ),
    tags(
        (name = "claim", description = "Faucet claim endpoints"),
        (name = "status", description = "Faucet status endpoints"),
        (name = "health", description = "Health check endpoints"),
    )
)]
pub struct ApiDoc;

pub fn swagger_routes() -> Router {
    Router::new()
        .merge(SwaggerUi::new("/swagger-ui").url("/api-docs/openapi.json", ApiDoc::openapi()))
}
```

---

## MEDIUM Priority Fixes

### FIX-7.13: Add request logging middleware

**Файл:** `src/api/middleware/logging.rs`

```rust
use axum::middleware::Next;
use tracing::Span;

pub async fn request_logging<B>(
    request: Request<B>,
    next: Next<B>,
) -> Response {
    let method = request.method().clone();
    let uri = request.uri().clone();
    let request_id = request
        .headers()
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("-");

    let span = tracing::info_span!(
        "http_request",
        method = %method,
        uri = %uri,
        request_id = %request_id,
    );

    let start = std::time::Instant::now();
    let response = next.run(request).instrument(span).await;
    let duration = start.elapsed();

    tracing::info!(
        method = %method,
        uri = %uri,
        status = %response.status(),
        duration_ms = %duration.as_millis(),
        request_id = %request_id,
        "Request completed"
    );

    response
}
```

---

### FIX-7.14: Add metrics endpoint protection

**Проблема:** /metrics доступен без авторизации

**Файл:** `src/api/router.rs`

```rust
// Metrics endpoint with optional basic auth
async fn metrics_handler(
    headers: HeaderMap,
    State(config): State<Arc<AppConfig>>,
) -> Result<impl IntoResponse, StatusCode> {
    // Check if metrics auth is enabled
    if let Some(auth) = &config.metrics.basic_auth {
        let provided = headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok());

        let expected = format!(
            "Basic {}",
            base64::encode(format!("{}:{}", auth.username, auth.password))
        );

        if provided != Some(&expected) {
            return Err(StatusCode::UNAUTHORIZED);
        }
    }

    // Return metrics
    let encoder = prometheus::TextEncoder::new();
    let metrics = prometheus::gather();
    let output = encoder.encode_to_string(&metrics).unwrap();

    Ok(([(header::CONTENT_TYPE, "text/plain")], output))
}
```

---

### FIX-7.15: Validate network parameter

**Файл:** `src/features/claim/presentation/handlers.rs`

```rust
/// Valid network names
const VALID_NETWORKS: &[&str] = &["mainnet", "testnet", "testnet-10", "testnet-11", "devnet", "simnet"];

fn validate_network(network: &str) -> Result<(), ApiError> {
    if !VALID_NETWORKS.contains(&network) {
        return Err(ApiError::bad_request(
            format!("Invalid network: '{}'. Valid networks: {:?}", network, VALID_NETWORKS)
        ));
    }
    Ok(())
}
```

---

## LOW Priority Fixes

### FIX-7.16: Add compression middleware

**Файл:** `src/api/router.rs`

```rust
use tower_http::compression::CompressionLayer;

pub fn build_router(...) -> Router {
    Router::new()
        // ...
        .layer(CompressionLayer::new())
}
```

---

### FIX-7.17: Add graceful shutdown

**Файл:** `src/bootstrap/server.rs`

```rust
pub async fn run(config: AppConfig) -> Result<()> {
    // ... setup ...

    let listener = TcpListener::bind(&addr).await?;

    tracing::info!("Server listening on {}", addr);

    // Graceful shutdown
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("Failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("Failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => tracing::info!("Received Ctrl+C, shutting down"),
        _ = terminate => tracing::info!("Received SIGTERM, shutting down"),
    }
}
```

---

## Чек-лист выполнения

- [ ] FIX-7.1: IP Spoofing fix (trusted proxies)
- [ ] FIX-7.2: CORS restricted origins
- [ ] FIX-7.3: HTTP rate limiting (tower_governor)
- [ ] FIX-7.4: Security headers
- [ ] FIX-7.5: Address-network validation
- [ ] FIX-7.6: Captcha token validation
- [ ] FIX-7.7: Safe error messages
- [ ] FIX-7.8: Request timeout
- [ ] FIX-7.9: Body size limit
- [ ] FIX-7.10: Request ID in responses
- [ ] FIX-7.11: Unified error format
- [ ] FIX-7.12: OpenAPI docs
- [ ] FIX-7.13: Request logging
- [ ] FIX-7.14: Metrics auth
- [ ] FIX-7.15: Network validation
- [ ] FIX-7.16: Compression
- [ ] FIX-7.17: Graceful shutdown

## Верификация

```bash
# Security scan
cargo audit

# Test security headers
curl -I http://localhost:8080/health

# Test CORS
curl -H "Origin: https://evil.com" -I http://localhost:8080/api/v1/devnet/status

# Test rate limiting
for i in {1..50}; do curl -s http://localhost:8080/api/v1/devnet/status; done

# Integration tests
cargo test --test api_tests
```

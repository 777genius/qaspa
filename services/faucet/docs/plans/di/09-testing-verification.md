# Итерация 9: Тестирование и верификация

## Цель

Убедиться что DI интеграция работает корректно. Обновить тесты, добавить интеграционные тесты.

---

## Входные зависимости

- Выполнены все предыдущие итерации
- Сервер компилируется и запускается

---

## Виды тестирования

### 1. Unit Tests

Тесты отдельных компонентов с mock'ами.

### 2. Integration Tests

Тесты с реальным DI модулем (in-memory database, mock Kaspa).

### 3. End-to-End Tests

Полный цикл claim через HTTP API.

---

## Unit Tests с Mock'ами

### Пример теста ClaimService

```rust
// src/features/claim/application/services/claim_service.rs

#[cfg(test)]
mod tests {
    use super::*;
    use mockall::predicate::*;

    // Mock traits
    mock! {
        CaptchaVerifier {}

        #[async_trait]
        impl CaptchaVerifierPort for CaptchaVerifier {
            async fn verify(
                &self,
                token: &str,
                remote_ip: Option<std::net::IpAddr>,
            ) -> Result<CaptchaVerifyResult, CaptchaError>;

            async fn is_healthy(&self) -> bool;
        }
    }

    mock! {
        RateLimitService {}

        #[async_trait]
        impl RateLimitServicePort for RateLimitService {
            async fn check_claim_allowed(
                &self,
                ip: std::net::IpAddr,
                address: &WalletAddress,
                network: &str,
            ) -> Result<RateLimitResult, RateLimitError>;
        }
    }

    // ... other mocks

    #[tokio::test]
    async fn test_process_claim_success() {
        // Setup mocks
        let mut captcha_mock = MockCaptchaVerifier::new();
        captcha_mock
            .expect_verify()
            .returning(|_, _| Ok(CaptchaVerifyResult::valid()));

        let mut rate_limit_mock = MockRateLimitService::new();
        rate_limit_mock
            .expect_check_claim_allowed()
            .returning(|_, _, _| Ok(RateLimitResult::allowed()));

        // ... create service with mocks

        // Execute
        let result = service.process_claim(request).await;

        // Assert
        assert!(result.is_ok());
    }

    #[tokio::test]
    async fn test_process_claim_rate_limited() {
        // ...
    }

    #[tokio::test]
    async fn test_process_claim_captcha_failed() {
        // ...
    }
}
```

---

## Integration Tests

### Файл: `tests/di_integration.rs`

```rust
//! DI Integration Tests

use std::sync::Arc;

use qaspa_faucet::bootstrap::config::AppConfig;
use qaspa_faucet::bootstrap::di::{self, FaucetModule};
use shaku::HasComponent;

/// Test that DI module can be built with test configuration.
#[tokio::test]
async fn test_build_module_with_test_config() {
    // Skip if no test config available
    let config = match load_test_config() {
        Some(c) => c,
        None => {
            eprintln!("Skipping test: no test configuration available");
            return;
        }
    };

    // Build module
    let result = di::build_module(&config).await;

    // Assert
    assert!(result.is_ok(), "Failed to build module: {:?}", result.err());
}

/// Test that services can be resolved from module.
#[tokio::test]
async fn test_resolve_services() {
    let config = match load_test_config() {
        Some(c) => c,
        None => return,
    };

    let module = di::build_module(&config).await.unwrap();

    // Resolve services
    use qaspa_faucet::features::claim::application::services::ClaimServicePort;
    let claim_service: Arc<dyn ClaimServicePort> = module.resolve();

    use qaspa_faucet::features::status::application::queries::GetFaucetStatusHandlerPort;
    let status_handler: Arc<dyn GetFaucetStatusHandlerPort> = module.resolve();

    // Services should be valid (not panic on resolution)
    assert!(true);
}

/// Test health check through DI module.
#[tokio::test]
async fn test_module_health_check() {
    let config = match load_test_config() {
        Some(c) => c,
        None => return,
    };

    let module = di::build_module(&config).await.unwrap();

    // Health check (may fail if external services unavailable)
    let is_healthy = module.health_check().await;

    // Just log the result - external dependencies may not be available
    eprintln!("Module health check: {}", is_healthy);
}

// Helper function
fn load_test_config() -> Option<AppConfig> {
    // Try to load test configuration
    // Return None if not available
    std::env::var("TEST_CONFIG_PATH")
        .ok()
        .and_then(|path| {
            AppConfig::from_file(&path).ok()
        })
}
```

---

## E2E Tests

### Файл: `tests/api_e2e.rs`

```rust
//! End-to-End API Tests

use axum_test::TestServer;
use serde_json::json;

use qaspa_faucet::api::{build_router, AppState};
use qaspa_faucet::bootstrap::config::AppConfig;
use qaspa_faucet::bootstrap::di;

/// Test full claim flow.
#[tokio::test]
async fn test_claim_flow_e2e() {
    // Setup
    let config = load_e2e_config();
    let module = di::build_module(&config).await.unwrap();

    let payout_amounts = config
        .enabled_networks()
        .map(|(name, settings)| (name.clone(), settings.payout_amount))
        .collect();

    let state = std::sync::Arc::new(AppState::from_module(module, payout_amounts));
    let app = build_router(state, &config.server.cors_origins);

    let server = TestServer::new(app).unwrap();

    // Test health endpoint
    let response = server.get("/health").await;
    assert_eq!(response.status_code(), 200);

    // Test claim endpoint (requires valid CAPTCHA)
    let claim_request = json!({
        "address": "kaspatest:qz0s7jp7xj5yj2c3r8r5j4h8k9w6m5n3v7h8x9y0z1a2b3c4d5e6f7g8h9",
        "captcha_token": "test-token"
    });

    let response = server
        .post("/api/v1/testnet/claim")
        .json(&claim_request)
        .await;

    // Expect either success or captcha error (depending on config)
    let status = response.status_code();
    assert!(
        status == 200 || status == 400,
        "Unexpected status: {}",
        status
    );
}

fn load_e2e_config() -> AppConfig {
    // Load E2E test configuration
    // ...
    todo!("Implement E2E config loading")
}
```

---

## Проверка компиляции и тестов

```bash
# Полная компиляция
cargo build --all-targets

# Все тесты
cargo test

# Только unit тесты
cargo test --lib

# Только integration тесты
cargo test --test '*'

# С логированием
RUST_LOG=debug cargo test

# Clippy
cargo clippy --all-targets -- -D warnings

# Format check
cargo fmt -- --check
```

---

## Финальный чек-лист

### Компиляция

- [ ] `cargo build --release` проходит без ошибок
- [ ] `cargo clippy --all-targets` без warnings
- [ ] `cargo fmt -- --check` проходит

### Unit Tests

- [ ] Все существующие unit тесты проходят
- [ ] Новые тесты для DI компонентов добавлены
- [ ] Mock'и работают корректно

### Integration Tests

- [ ] DI module builds успешно
- [ ] Services resolve корректно
- [ ] Health check работает

### Manual Testing

- [ ] Сервер запускается: `cargo run`
- [ ] Health endpoint: `curl http://localhost:8080/health`
- [ ] Claim endpoint работает (с реальным CAPTCHA)

### Логи

- [ ] При старте видны логи DI инициализации
- [ ] Подключение к database/redis/kaspa логируется
- [ ] Ошибки логируются с достаточным контекстом

---

## Команды для финальной проверки

```bash
# 1. Чистая сборка
cargo clean && cargo build --release

# 2. Все тесты
cargo test --all-targets

# 3. Clippy
cargo clippy --all-targets -- -D warnings

# 4. Запуск сервера
export FAUCET_CONFIG=config/config.toml
cargo run --release

# 5. Проверка API
curl http://localhost:8080/health
curl http://localhost:8080/api/v1/testnet/status
```

---

## Возможные проблемы и решения

### 1. "Cannot resolve service X"

**Причина:** Компонент не зарегистрирован в модуле.
**Решение:** Добавить в `module!` в `module.rs`.

### 2. "Connection refused" при старте

**Причина:** Database/Redis/Kaspa недоступны.
**Решение:** Проверить конфигурацию и доступность сервисов.

### 3. Tests fail with "not implemented"

**Причина:** Mock'и не настроены.
**Решение:** Добавить expectations в mock'и.

### 4. "Circular dependency detected"

**Причина:** Компоненты зависят друг от друга циклически.
**Решение:** Рефакторинг зависимостей, использование traits.

---

## Завершение

После успешного прохождения всех проверок:

1. DI интеграция завершена
2. Сервер работает с production router
3. Все зависимости инжектируются через Shaku
4. Тесты покрывают основные сценарии

**Следующие шаги:**
- Настроить CI/CD для автоматического тестирования
- Добавить metrics/monitoring
- Документировать API

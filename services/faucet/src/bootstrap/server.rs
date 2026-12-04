//! HTTP server initialization

use std::net::SocketAddr;
use std::sync::Arc;

use anyhow::Result;
use sea_orm_migration::MigratorTrait;
use shaku::{HasComponent, Interface};
use tokio::signal;
use tracing::{info, warn};

use super::config::AppConfig;
use super::di::{build_module, FaucetModule, KaspaRegistry};
use crate::api::{self, AppState, GlobalRateLimitConfig};
use crate::features::admin::{AdminServiceImpl, AdminState};
use crate::features::keys::{KeyManagerImpl, KeysState};
use crate::features::claim::application::services::ClaimServicePort;
use crate::features::health::infrastructure::{
    CompositeHealthChecker, DatabaseHealthChecker, KaspaHealthChecker, RedisHealthChecker,
};
use crate::features::metrics::PrometheusMetricsCollector;
use crate::features::rate_limit::application::ports::RateLimiter;
use crate::features::status::application::queries::GetFaucetStatusHandlerPort;
use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;

/// Run the HTTP server with the given configuration.
///
/// # Errors
///
/// Returns error if server fails to bind or start.
pub async fn run(config: AppConfig) -> Result<()> {
    // 1. Build DI module (initializes all connections)
    let module = build_module(&config).await?;
    info!("DI module initialized");

    // 1.5. Validate pools are properly initialized (fail fast with clear error)
    validate_pools(&module)?;

    // 2. Run migrations using connection from module
    let db_pool: Arc<dyn DatabasePool> = module.resolve();
    migration::Migrator::up(db_pool.connection(), None).await?;
    info!("Migrations applied");

    // 3. Resolve services from module
    let claim_service: Arc<dyn ClaimServicePort> = module.resolve();
    let status_handler: Arc<dyn GetFaucetStatusHandlerPort> = module.resolve();
    let rate_limiter: Arc<dyn RateLimiter> = module.resolve();
    let kaspa_registry: Arc<dyn KaspaRegistry> = module.resolve();
    let redis_pool: Arc<dyn RedisPool> = module.resolve();

    // 4. Build health checker with dependency checkers
    let health_checker = build_health_checker(
        db_pool.connection().clone(),
        redis_pool.pool().clone(),
        &kaspa_registry,
    );
    info!("Health checker initialized with {} dependency checkers",
          health_checker.checker_count());

    // 5. Initialize Prometheus metrics collector
    let metrics_collector = Arc::new(PrometheusMetricsCollector::new()?);
    info!("Prometheus metrics collector initialized");

    // 6. Create AppState with DI-resolved services
    let app_state = Arc::new(AppState::new(
        claim_service,
        status_handler,
        rate_limiter.clone(),
        Arc::new(health_checker),
        metrics_collector,
    ));

    // 7. Build admin state if enabled
    let (admin_state, admin_token) = if config.admin.enabled {
        let admin_service = Arc::new(AdminServiceImpl::new(
            rate_limiter,
            db_pool,
            redis_pool,
        ));
        let admin_state = Arc::new(AdminState {
            admin_service,
        });
        info!("Admin API service initialized");
        (Some(admin_state), Some(config.admin.token.clone()))
    } else {
        info!("Admin API is disabled");
        (None, None)
    };

    // 8. Build keys state if admin enabled
    let keys_state = if config.admin.enabled {
        let key_manager = Arc::new(KeyManagerImpl::new());

        // Initialize keys from enabled networks in config
        // SECURITY: Fail fast if key initialization fails - don't start with missing keys
        let mut initialized_count = 0;
        for (network, network_config) in config.enabled_networks() {
            key_manager.init_network(
                network,
                network_config.private_key.clone(),
                network_config.faucet_address.clone(),
            ).map_err(|e| {
                anyhow::anyhow!("Failed to initialize key for network '{}': {}. \
                    Check your configuration and ensure private keys are valid.", network, e)
            })?;
            initialized_count += 1;
        }

        if initialized_count == 0 {
            warn!("Key manager initialized but no networks configured - keys API will have limited functionality");
        } else {
            info!("Key manager initialized for {} networks", initialized_count);
        }
        Some(Arc::new(KeysState { key_manager }))
    } else {
        None
    };

    // 9. Build global rate limit config from settings
    let global_rate_limit = GlobalRateLimitConfig {
        requests_per_second: config.rate_limit.requests_per_second,
        burst_size: config.rate_limit.burst_size,
    };

    // 10. Build router with full functionality
    let app = api::build_router(
        app_state,
        &config.server.cors_origins,
        admin_state,
        admin_token,
        keys_state,
        global_rate_limit,
    );

    // 11. Parse address
    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port).parse()?;

    info!("Starting server on http://{}", addr);

    // 12. Bind and serve with graceful shutdown
    // Use into_make_service_with_connect_info to make client IP available
    // for rate limiter's SmartIpKeyExtractor
    let listener = tokio::net::TcpListener::bind(addr).await?;

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await?;

    // 13. Cleanup after shutdown - disconnect all Kaspa clients
    info!("Server stopped, disconnecting Kaspa clients...");
    kaspa_registry.disconnect_all().await;
    info!("Cleanup complete");

    Ok(())
}

/// Wait for shutdown signal (SIGTERM or Ctrl+C).
async fn shutdown_signal() {
    let ctrl_c = async {
        match signal::ctrl_c().await {
            Ok(()) => {}
            Err(e) => {
                warn!("Failed to install Ctrl+C handler: {}. Shutdown may not work properly.", e);
                // Wait forever since we can't install the handler
                std::future::pending::<()>().await;
            }
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match signal::unix::signal(signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(e) => {
                warn!("Failed to install SIGTERM handler: {}. SIGTERM shutdown will not work.", e);
                // Wait forever since we can't install the handler
                std::future::pending::<()>().await;
            }
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {
            info!("Received Ctrl+C, initiating graceful shutdown...");
        }
        _ = terminate => {
            info!("Received SIGTERM, initiating graceful shutdown...");
        }
    }
}

/// Accessor for the DI module (for testing and shutdown hooks).
pub struct AppContext {
    pub module: Arc<FaucetModule>,
    pub config: AppConfig,
}

impl AppContext {
    pub async fn new(config: AppConfig) -> Result<Self> {
        let module = build_module(&config).await?;
        Ok(Self { module, config })
    }

    /// Resolve a component from the DI module.
    pub fn resolve<T: Interface + ?Sized>(&self) -> Arc<T>
    where
        FaucetModule: HasComponent<T>,
    {
        self.module.resolve()
    }
}

/// Validate that all critical infrastructure pools are initialized.
///
/// Call this immediately after `build_module()` to fail fast with a clear
/// error message instead of panicking on first request.
///
/// # Errors
///
/// Returns error if any required pool is not initialized.
fn validate_pools(module: &FaucetModule) -> Result<()> {
    let db_pool: Arc<dyn DatabasePool> = module.resolve();
    let redis_pool: Arc<dyn RedisPool> = module.resolve();

    if db_pool.try_connection().is_none() {
        anyhow::bail!(
            "Database pool not initialized. Check DATABASE_URL configuration."
        );
    }

    if redis_pool.try_pool().is_none() {
        anyhow::bail!(
            "Redis pool not initialized. Check REDIS_URL configuration."
        );
    }

    info!("Infrastructure pools validated");
    Ok(())
}

/// Build the composite health checker with all dependency checkers.
///
/// Creates health checkers for:
/// - PostgreSQL database
/// - Redis cache
/// - All connected Kaspa networks
fn build_health_checker(
    db_conn: sea_orm::DatabaseConnection,
    redis_pool: deadpool_redis::Pool,
    kaspa_registry: &Arc<dyn KaspaRegistry>,
) -> CompositeHealthChecker {
    let checker = CompositeHealthChecker::new(env!("CARGO_PKG_VERSION"));

    // Database health checker
    checker.register(Arc::new(DatabaseHealthChecker::new("database", db_conn)));

    // Redis health checker
    checker.register(Arc::new(RedisHealthChecker::new("redis", redis_pool)));

    // Kaspa network health checkers
    for network_name in kaspa_registry.networks() {
        if let Some(client) = kaspa_registry.get_client(&network_name) {
            checker.register(Arc::new(KaspaHealthChecker::new(
                format!("kaspa-{}", network_name),
                client,
            )));
        }
    }

    checker
}

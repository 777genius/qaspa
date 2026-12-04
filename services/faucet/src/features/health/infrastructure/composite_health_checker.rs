//! Composite health checker implementation
//!
//! Aggregates multiple dependency health checkers into a single health check.

use std::sync::{Arc, RwLock};

use async_trait::async_trait;
use shaku::Component;
use tracing::{debug, warn};

use crate::features::health::application::ports::HealthChecker;
use crate::features::health::domain::{DependencyHealth, HealthStatus};

use super::dependency_checkers::DependencyHealthChecker;

/// Adapter: Composite health checker
///
/// Implements the HealthChecker port by aggregating multiple dependency
/// health checkers and running them concurrently.
///
/// # Architecture
///
/// This is an infrastructure adapter that implements the HealthChecker port.
/// It follows the Composite pattern to aggregate multiple health checkers
/// and runs them in parallel for efficiency.
#[derive(Component)]
#[shaku(interface = HealthChecker)]
pub struct CompositeHealthChecker {
    /// List of dependency health checkers
    #[shaku(default)]
    checkers: Arc<RwLock<Vec<Arc<dyn DependencyHealthChecker>>>>,
    /// Service version for health response
    #[shaku(default = env!("CARGO_PKG_VERSION").to_string())]
    version: String,
}

impl CompositeHealthChecker {
    /// Create a new composite health checker.
    pub fn new(version: impl Into<String>) -> Self {
        Self {
            checkers: Arc::new(RwLock::new(Vec::new())),
            version: version.into(),
        }
    }

    /// Register a dependency health checker.
    ///
    /// If the internal lock is poisoned, logs a warning and skips registration.
    pub fn register(&self, checker: Arc<dyn DependencyHealthChecker>) {
        match self.checkers.write() {
            Ok(mut checkers) => checkers.push(checker),
            Err(e) => {
                warn!("Failed to register health checker: lock poisoned: {}", e);
            }
        }
    }

    /// Register a dependency health checker (builder pattern).
    ///
    /// If the internal lock is poisoned, logs a warning and continues.
    pub fn with_checker(self, checker: Arc<dyn DependencyHealthChecker>) -> Self {
        match self.checkers.write() {
            Ok(mut checkers) => checkers.push(checker),
            Err(e) => {
                warn!("Failed to register health checker: lock poisoned: {}", e);
            }
        }
        self
    }

    /// Get the number of registered checkers.
    ///
    /// Returns 0 if the internal lock is poisoned.
    pub fn checker_count(&self) -> usize {
        self.checkers.read().map(|c| c.len()).unwrap_or_else(|e| {
            warn!("Failed to read checker count: lock poisoned: {}", e);
            0
        })
    }
}

impl Default for CompositeHealthChecker {
    fn default() -> Self {
        Self::new(env!("CARGO_PKG_VERSION"))
    }
}

#[async_trait]
impl HealthChecker for CompositeHealthChecker {
    async fn check_health(&self) -> HealthStatus {
        let checkers = match self.checkers.read() {
            Ok(c) => c.clone(),
            Err(e) => {
                warn!("Health check failed: lock poisoned: {}", e);
                // Return unhealthy status with lock poisoned error
                return HealthStatus::new(
                    &self.version,
                    vec![DependencyHealth::unhealthy(
                        "internal",
                        "Internal error: health checker lock poisoned",
                    )],
                );
            }
        };

        if checkers.is_empty() {
            debug!("No health checkers registered, returning healthy status");
            return HealthStatus::healthy(&self.version);
        }

        // Run all health checks concurrently using tokio::spawn
        let mut handles = Vec::with_capacity(checkers.len());
        for checker in checkers {
            handles.push(tokio::spawn(async move { checker.check().await }));
        }

        // Collect results
        let mut results: Vec<DependencyHealth> = Vec::with_capacity(handles.len());
        for handle in handles {
            match handle.await {
                Ok(health) => results.push(health),
                Err(e) => {
                    tracing::warn!("Health check task failed: {}", e);
                    results.push(DependencyHealth::unhealthy(
                        "unknown",
                        format!("Health check failed: {}", e),
                    ));
                }
            }
        }

        debug!(
            "Health check completed: {} dependencies checked",
            results.len()
        );

        HealthStatus::new(&self.version, results)
    }

    async fn is_ready(&self) -> bool {
        let status = self.check_health().await;
        status.is_ready()
    }

    async fn is_alive(&self) -> bool {
        // Simple liveness check - we're alive if we can execute code
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::health::domain::DependencyHealth;

    /// Mock health checker for testing
    struct MockHealthChecker {
        name: String,
        healthy: bool,
    }

    impl MockHealthChecker {
        fn new(name: &str, healthy: bool) -> Self {
            Self {
                name: name.to_string(),
                healthy,
            }
        }
    }

    #[async_trait]
    impl DependencyHealthChecker for MockHealthChecker {
        fn name(&self) -> &str {
            &self.name
        }

        async fn check(&self) -> DependencyHealth {
            if self.healthy {
                DependencyHealth::healthy(&self.name, None)
            } else {
                DependencyHealth::unhealthy(&self.name, "Mock failure")
            }
        }
    }

    #[tokio::test]
    async fn test_empty_checker_returns_healthy() {
        let checker = CompositeHealthChecker::new("1.0.0");
        let status = checker.check_health().await;

        assert!(status.is_healthy());
        assert!(status.dependencies.is_empty());
    }

    #[tokio::test]
    async fn test_all_healthy_returns_healthy() {
        let checker = CompositeHealthChecker::new("1.0.0")
            .with_checker(Arc::new(MockHealthChecker::new("db", true)))
            .with_checker(Arc::new(MockHealthChecker::new("redis", true)));

        let status = checker.check_health().await;

        assert!(status.is_healthy());
        assert_eq!(status.dependencies.len(), 2);
    }

    #[tokio::test]
    async fn test_one_unhealthy_returns_unhealthy() {
        let checker = CompositeHealthChecker::new("1.0.0")
            .with_checker(Arc::new(MockHealthChecker::new("db", true)))
            .with_checker(Arc::new(MockHealthChecker::new("redis", false)));

        let status = checker.check_health().await;

        assert!(!status.is_healthy());
        assert!(!status.is_ready());
    }

    #[tokio::test]
    async fn test_is_ready_with_healthy_deps() {
        let checker = CompositeHealthChecker::new("1.0.0")
            .with_checker(Arc::new(MockHealthChecker::new("db", true)));

        assert!(checker.is_ready().await);
    }

    #[tokio::test]
    async fn test_is_alive_always_true() {
        let checker = CompositeHealthChecker::new("1.0.0");
        assert!(checker.is_alive().await);
    }

    #[tokio::test]
    async fn test_register_checker() {
        let checker = CompositeHealthChecker::new("1.0.0");
        assert_eq!(checker.checker_count(), 0);

        checker.register(Arc::new(MockHealthChecker::new("db", true)));
        assert_eq!(checker.checker_count(), 1);
    }
}

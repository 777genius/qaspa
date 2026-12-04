//! HealthChecker port
//!
//! Interface for health checking implementations.

use async_trait::async_trait;
use shaku::Interface;

use crate::features::health::domain::HealthStatus;

/// Port: Health checker interface
///
/// Implementations check the health of various dependencies and return
/// an aggregated health status. This follows the Hexagonal Architecture
/// pattern where ports define interfaces and adapters implement them.
///
/// # Implementors
///
/// - `CompositeHealthChecker` - Aggregates multiple dependency checkers
#[async_trait]
pub trait HealthChecker: Interface + Send + Sync {
    /// Check the health of all dependencies.
    ///
    /// Returns a comprehensive health status including the status of
    /// all registered dependencies (database, Redis, Kaspa nodes, etc.).
    async fn check_health(&self) -> HealthStatus;

    /// Check if the service is ready to accept traffic.
    ///
    /// This is a simplified check suitable for Kubernetes readiness probes.
    /// Returns true if all critical dependencies are available.
    async fn is_ready(&self) -> bool;

    /// Check if the service is alive.
    ///
    /// This is a simplified check suitable for Kubernetes liveness probes.
    /// Returns true if the service is running (doesn't check dependencies).
    async fn is_alive(&self) -> bool {
        // Default: service is alive if we can execute this code
        true
    }
}

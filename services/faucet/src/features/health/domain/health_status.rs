//! Health status value objects
//!
//! Immutable types representing health check results.

use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Overall health status.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    /// Service is healthy and operational
    Healthy,
    /// Service is degraded but functional
    Degraded,
    /// Service is unhealthy
    Unhealthy,
}

impl Status {
    /// Combine two statuses, returning the worst one.
    pub fn combine(self, other: Status) -> Status {
        match (self, other) {
            (Status::Unhealthy, _) | (_, Status::Unhealthy) => Status::Unhealthy,
            (Status::Degraded, _) | (_, Status::Degraded) => Status::Degraded,
            _ => Status::Healthy,
        }
    }

    /// Check if status is healthy.
    pub fn is_healthy(&self) -> bool {
        matches!(self, Status::Healthy)
    }

    /// Check if status allows traffic (healthy or degraded).
    pub fn is_ready(&self) -> bool {
        matches!(self, Status::Healthy | Status::Degraded)
    }
}

impl Default for Status {
    fn default() -> Self {
        Status::Healthy
    }
}

/// Health status of a single dependency.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyHealth {
    /// Dependency name (e.g., "database", "redis", "kaspa-testnet")
    pub name: String,
    /// Current status
    pub status: DependencyStatus,
    /// Response time (if available)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_time_ms: Option<u64>,
    /// Optional status message
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

impl DependencyHealth {
    /// Create a healthy dependency status.
    pub fn healthy(name: impl Into<String>, response_time: Option<Duration>) -> Self {
        Self {
            name: name.into(),
            status: DependencyStatus::Connected,
            response_time_ms: response_time.map(|d| d.as_millis() as u64),
            message: None,
        }
    }

    /// Create an unhealthy dependency status.
    pub fn unhealthy(name: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            status: DependencyStatus::Disconnected,
            response_time_ms: None,
            message: Some(message.into()),
        }
    }

    /// Create a degraded dependency status.
    pub fn degraded(
        name: impl Into<String>,
        message: impl Into<String>,
        response_time: Option<Duration>,
    ) -> Self {
        Self {
            name: name.into(),
            status: DependencyStatus::Degraded,
            response_time_ms: response_time.map(|d| d.as_millis() as u64),
            message: Some(message.into()),
        }
    }

    /// Get the overall status from this dependency.
    pub fn to_status(&self) -> Status {
        match self.status {
            DependencyStatus::Connected => Status::Healthy,
            DependencyStatus::Degraded => Status::Degraded,
            DependencyStatus::Disconnected => Status::Unhealthy,
        }
    }
}

/// Status of a single dependency.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DependencyStatus {
    /// Dependency is connected and responding normally
    Connected,
    /// Dependency is connected but experiencing issues
    Degraded,
    /// Dependency is not connected
    Disconnected,
}

/// Overall health check result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthStatus {
    /// Overall status
    pub status: Status,
    /// Version of the service
    pub version: String,
    /// Individual dependency statuses
    pub dependencies: Vec<DependencyHealth>,
}

impl HealthStatus {
    /// Create a new health status from dependency checks.
    pub fn new(version: impl Into<String>, dependencies: Vec<DependencyHealth>) -> Self {
        let status = dependencies
            .iter()
            .map(|d| d.to_status())
            .fold(Status::Healthy, |acc, s| acc.combine(s));

        Self {
            status,
            version: version.into(),
            dependencies,
        }
    }

    /// Create a simple healthy status without dependency details.
    pub fn healthy(version: impl Into<String>) -> Self {
        Self {
            status: Status::Healthy,
            version: version.into(),
            dependencies: Vec::new(),
        }
    }

    /// Check if the service is ready to accept traffic.
    pub fn is_ready(&self) -> bool {
        self.status.is_ready()
    }

    /// Check if all dependencies are healthy.
    pub fn is_healthy(&self) -> bool {
        self.status.is_healthy()
    }
}

impl Default for HealthStatus {
    fn default() -> Self {
        Self {
            status: Status::Healthy,
            version: env!("CARGO_PKG_VERSION").to_string(),
            dependencies: Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_status_combine() {
        assert_eq!(Status::Healthy.combine(Status::Healthy), Status::Healthy);
        assert_eq!(Status::Healthy.combine(Status::Degraded), Status::Degraded);
        assert_eq!(Status::Healthy.combine(Status::Unhealthy), Status::Unhealthy);
        assert_eq!(Status::Degraded.combine(Status::Degraded), Status::Degraded);
        assert_eq!(
            Status::Degraded.combine(Status::Unhealthy),
            Status::Unhealthy
        );
    }

    #[test]
    fn test_status_is_ready() {
        assert!(Status::Healthy.is_ready());
        assert!(Status::Degraded.is_ready());
        assert!(!Status::Unhealthy.is_ready());
    }

    #[test]
    fn test_dependency_health_healthy() {
        let dep = DependencyHealth::healthy("database", Some(Duration::from_millis(5)));
        assert_eq!(dep.status, DependencyStatus::Connected);
        assert_eq!(dep.response_time_ms, Some(5));
        assert!(dep.message.is_none());
    }

    #[test]
    fn test_dependency_health_unhealthy() {
        let dep = DependencyHealth::unhealthy("redis", "Connection refused");
        assert_eq!(dep.status, DependencyStatus::Disconnected);
        assert_eq!(dep.message, Some("Connection refused".to_string()));
    }

    #[test]
    fn test_health_status_combines_dependencies() {
        let deps = vec![
            DependencyHealth::healthy("db", None),
            DependencyHealth::degraded("redis", "slow", None),
        ];
        let status = HealthStatus::new("1.0.0", deps);
        assert_eq!(status.status, Status::Degraded);
        assert!(status.is_ready());
        assert!(!status.is_healthy());
    }

    #[test]
    fn test_health_status_unhealthy_if_any_disconnected() {
        let deps = vec![
            DependencyHealth::healthy("db", None),
            DependencyHealth::unhealthy("kaspa", "node unreachable"),
        ];
        let status = HealthStatus::new("1.0.0", deps);
        assert_eq!(status.status, Status::Unhealthy);
        assert!(!status.is_ready());
    }
}

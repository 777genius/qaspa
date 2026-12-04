//! Health check feature
//!
//! Provides health and readiness endpoints for Kubernetes-style probes.
//!
//! # Architecture
//!
//! - **domain** - Value objects (HealthStatus, DependencyHealth)
//! - **application/ports** - HealthChecker trait
//! - **infrastructure** - CompositeHealthChecker, dependency checkers
//! - **presentation** - HTTP handlers

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

// Re-export commonly used types
pub use application::HealthChecker;
pub use domain::{DependencyHealth, HealthStatus, Status};
pub use infrastructure::CompositeHealthChecker;

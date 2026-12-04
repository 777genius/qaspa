//! Health check domain layer
//!
//! Contains value objects for health status representation.

mod health_status;

pub use health_status::{DependencyHealth, DependencyStatus, HealthStatus, Status};

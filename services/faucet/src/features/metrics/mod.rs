//! Prometheus metrics feature
//!
//! Provides metrics collection and export for monitoring.
//!
//! # Architecture
//!
//! - **application/ports** - MetricsCollector trait
//! - **infrastructure** - PrometheusMetricsCollector adapter
//! - **presentation** - HTTP handler for /metrics endpoint

pub mod application;
pub mod infrastructure;
pub mod presentation;

// Re-export commonly used types
pub use application::MetricsCollector;
pub use infrastructure::PrometheusMetricsCollector;

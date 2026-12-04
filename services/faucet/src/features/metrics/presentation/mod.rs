//! Metrics presentation layer
//!
//! Exposes Prometheus metrics endpoint at /metrics.

mod handlers;

pub use handlers::metrics_handler;

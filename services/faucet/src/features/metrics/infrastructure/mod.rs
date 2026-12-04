//! Metrics infrastructure layer
//!
//! Contains implementations of metrics collection ports.

mod prometheus_metrics;

pub use prometheus_metrics::PrometheusMetricsCollector;

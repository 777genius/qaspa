//! Prometheus metrics adapter
//!
//! Implements MetricsCollector using the metrics crate with Prometheus exporter.

use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use metrics::{counter, describe_counter, describe_gauge, describe_histogram, gauge, histogram};
use metrics_exporter_prometheus::{Matcher, PrometheusBuilder, PrometheusHandle};
use tracing::{info, warn};

use crate::features::metrics::application::ports::MetricsCollector;

/// Maximum length for label values to prevent cardinality explosion.
const MAX_LABEL_LENGTH: usize = 32;

/// Known valid networks for metrics labels.
const VALID_NETWORKS: &[&str] = &["mainnet", "testnet", "devnet", "simnet"];

/// Sanitize a label value to prevent Prometheus cardinality explosion.
///
/// - Truncates to MAX_LABEL_LENGTH
/// - Replaces unknown networks with "unknown"
/// - Only allows alphanumeric and underscore characters
fn sanitize_network_label(network: &str) -> String {
    // Check if it's a known network
    if VALID_NETWORKS.contains(&network) {
        return network.to_string();
    }

    // For unknown networks, use "unknown" to prevent cardinality explosion
    warn!(
        "Unknown network label '{}' sanitized to 'unknown' to prevent cardinality explosion",
        network
    );
    "unknown".to_string()
}

/// Sanitize operation label - only allow known safe characters.
fn sanitize_operation_label(operation: &str) -> String {
    let sanitized: String = operation
        .chars()
        .take(MAX_LABEL_LENGTH)
        .filter(|c| c.is_alphanumeric() || *c == '_')
        .collect();

    if sanitized.is_empty() {
        "unknown".to_string()
    } else {
        sanitized
    }
}

/// Adapter: Prometheus-based metrics collector
///
/// Follows Hexagonal Architecture - implements the MetricsCollector port.
/// Uses the `metrics` crate with `metrics-exporter-prometheus` backend.
///
/// # Note
///
/// This component is NOT a Shaku component because `install_recorder()` can
/// only be called once per process. It's created manually in server.rs and
/// passed to AppState.
pub struct PrometheusMetricsCollector {
    /// Handle to render Prometheus metrics
    handle: Arc<PrometheusHandle>,
}

impl PrometheusMetricsCollector {
    /// Create a new Prometheus metrics collector
    ///
    /// This installs the global metrics recorder. Should only be called once.
    ///
    /// # Errors
    ///
    /// Returns error if histogram bucket configuration fails or if the
    /// Prometheus recorder cannot be installed (e.g., already installed).
    pub fn new() -> Result<Self> {
        // Configure histogram buckets for different metrics
        let handle = PrometheusBuilder::new()
            // Claim duration buckets: 0.1s to 30s
            .set_buckets_for_metric(
                Matcher::Full("faucet_claim_duration_seconds".to_string()),
                &[0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 15.0, 30.0],
            )
            .context("Failed to set claim duration histogram buckets")?
            // RPC duration buckets: 0.01s to 10s
            .set_buckets_for_metric(
                Matcher::Full("faucet_kaspa_rpc_duration_seconds".to_string()),
                &[0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0],
            )
            .context("Failed to set RPC duration histogram buckets")?
            // Request duration buckets: 0.001s to 10s
            .set_buckets_for_metric(
                Matcher::Full("faucet_request_duration_seconds".to_string()),
                &[0.001, 0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0],
            )
            .context("Failed to set request duration histogram buckets")?
            .install_recorder()
            .context("Failed to install Prometheus recorder. May already be installed.")?;

        info!("Prometheus metrics recorder initialized");

        let collector = Self {
            handle: Arc::new(handle),
        };

        // Register metric descriptions
        collector.register_descriptions();

        Ok(collector)
    }

    /// Register metric descriptions (HELP and TYPE comments)
    fn register_descriptions(&self) {
        // Counters
        describe_counter!(
            "faucet_claims_total",
            "Total number of claim requests"
        );
        describe_counter!(
            "faucet_claims_amount_sompi_total",
            "Total amount of SOMPI distributed"
        );
        describe_counter!(
            "faucet_errors_total",
            "Total number of errors by type"
        );
        describe_counter!(
            "faucet_rate_limit_hits_total",
            "Number of rate limit violations"
        );
        describe_counter!(
            "faucet_captcha_verifications_total",
            "CAPTCHA verification attempts by status"
        );

        // Histograms
        describe_histogram!(
            "faucet_request_duration_seconds",
            "HTTP request duration in seconds"
        );
        describe_histogram!(
            "faucet_claim_duration_seconds",
            "Time to process a claim end-to-end in seconds"
        );
        describe_histogram!(
            "faucet_kaspa_rpc_duration_seconds",
            "Kaspa RPC call duration in seconds"
        );

        // Gauges
        describe_gauge!(
            "faucet_balance_sompi",
            "Current faucet balance in SOMPI"
        );
        describe_gauge!(
            "faucet_info",
            "Faucet build information"
        );

        // Set static info gauge with version
        gauge!("faucet_info", "version" => env!("CARGO_PKG_VERSION")).set(1.0);
    }
}

// NOTE: Removed Default impl because new() now returns Result.
// Use PrometheusMetricsCollector::new()? instead.

impl MetricsCollector for PrometheusMetricsCollector {
    fn record_claim_success(&self, network: &str, amount_sompi: u64, duration: Duration) {
        let network = sanitize_network_label(network);
        counter!(
            "faucet_claims_total",
            "network" => network.clone(),
            "status" => "success"
        )
        .increment(1);

        counter!(
            "faucet_claims_amount_sompi_total",
            "network" => network.clone()
        )
        .increment(amount_sompi);

        histogram!(
            "faucet_claim_duration_seconds",
            "network" => network,
            "status" => "success"
        )
        .record(duration.as_secs_f64());
    }

    fn record_claim_failure(&self, network: &str, error_type: &str, duration: Duration) {
        let network = sanitize_network_label(network);
        let error_type = sanitize_operation_label(error_type);
        counter!(
            "faucet_claims_total",
            "network" => network.clone(),
            "status" => "failed"
        )
        .increment(1);

        counter!(
            "faucet_errors_total",
            "network" => network.clone(),
            "error_type" => error_type
        )
        .increment(1);

        histogram!(
            "faucet_claim_duration_seconds",
            "network" => network,
            "status" => "failed"
        )
        .record(duration.as_secs_f64());
    }

    fn record_rate_limit_hit(&self, network: &str, limit_type: &str) {
        let network = sanitize_network_label(network);
        let limit_type = sanitize_operation_label(limit_type);
        counter!(
            "faucet_rate_limit_hits_total",
            "network" => network,
            "limit_type" => limit_type
        )
        .increment(1);
    }

    fn record_captcha_result(&self, status: &str) {
        let status = sanitize_operation_label(status);
        counter!(
            "faucet_captcha_verifications_total",
            "status" => status
        )
        .increment(1);
    }

    fn set_balance(&self, network: &str, balance_sompi: u64) {
        let network = sanitize_network_label(network);
        gauge!(
            "faucet_balance_sompi",
            "network" => network
        )
        .set(balance_sompi as f64);
    }

    fn record_rpc_duration(&self, network: &str, operation: &str, duration: Duration) {
        let network = sanitize_network_label(network);
        let operation = sanitize_operation_label(operation);
        histogram!(
            "faucet_kaspa_rpc_duration_seconds",
            "network" => network,
            "operation" => operation
        )
        .record(duration.as_secs_f64());
    }

    fn record_request_duration(&self, method: &str, endpoint: &str, status_code: u16, duration: Duration) {
        let method = sanitize_operation_label(method);
        let endpoint = sanitize_operation_label(endpoint);
        histogram!(
            "faucet_request_duration_seconds",
            "method" => method,
            "endpoint" => endpoint,
            "status" => status_code.to_string()
        )
        .record(duration.as_secs_f64());
    }

    fn render(&self) -> String {
        self.handle.render()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Note: These tests can only run one at a time because PrometheusBuilder::install_recorder
    // can only be called once per process. In a real test suite, use #[serial] or separate test binaries.

    #[test]
    fn test_prometheus_collector_implements_interface() {
        fn assert_interface<T: MetricsCollector>() {}
        assert_interface::<PrometheusMetricsCollector>();
    }
}

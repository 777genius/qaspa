//! Metrics collection port
//!
//! Defines the abstraction for metrics collection, allowing different backends.

use std::time::Duration;

use shaku::Interface;

/// Port: Metrics collection abstraction
///
/// Implementations can use Prometheus, StatsD, OpenTelemetry, etc.
/// Follows Hexagonal Architecture - this is the port that domain/application layers use.
///
/// # Implementors
///
/// - `PrometheusMetricsCollector` - Prometheus-based implementation
/// - `NoOpMetricsCollector` - For testing
pub trait MetricsCollector: Interface + Send + Sync {
    /// Record a successful claim
    fn record_claim_success(&self, network: &str, amount_sompi: u64, duration: Duration);

    /// Record a failed claim
    fn record_claim_failure(&self, network: &str, error_type: &str, duration: Duration);

    /// Record rate limit hit
    fn record_rate_limit_hit(&self, network: &str, limit_type: &str);

    /// Record CAPTCHA verification result
    fn record_captcha_result(&self, status: &str);

    /// Update balance gauge
    fn set_balance(&self, network: &str, balance_sompi: u64);

    /// Record Kaspa RPC call duration
    fn record_rpc_duration(&self, network: &str, operation: &str, duration: Duration);

    /// Record HTTP request duration
    fn record_request_duration(&self, method: &str, endpoint: &str, status_code: u16, duration: Duration);

    /// Render metrics for export (implementation-specific format)
    fn render(&self) -> String;
}

/// No-op metrics collector for testing
#[derive(Clone, Default)]
pub struct NoOpMetricsCollector;

impl MetricsCollector for NoOpMetricsCollector {
    fn record_claim_success(&self, _network: &str, _amount_sompi: u64, _duration: Duration) {}
    fn record_claim_failure(&self, _network: &str, _error_type: &str, _duration: Duration) {}
    fn record_rate_limit_hit(&self, _network: &str, _limit_type: &str) {}
    fn record_captcha_result(&self, _status: &str) {}
    fn set_balance(&self, _network: &str, _balance_sompi: u64) {}
    fn record_rpc_duration(&self, _network: &str, _operation: &str, _duration: Duration) {}
    fn record_request_duration(&self, _method: &str, _endpoint: &str, _status_code: u16, _duration: Duration) {}
    fn render(&self) -> String {
        "# No-op metrics collector\n".to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_noop_collector_does_nothing() {
        let collector = NoOpMetricsCollector;
        collector.record_claim_success("testnet", 1000, Duration::from_secs(1));
        collector.record_claim_failure("testnet", "error", Duration::from_secs(1));
        collector.record_rate_limit_hit("testnet", "ip");
        collector.record_captcha_result("success");
        collector.set_balance("testnet", 1000);
        collector.record_rpc_duration("testnet", "get_balance", Duration::from_secs(1));
        collector.record_request_duration("POST", "/claim", 200, Duration::from_secs(1));

        let output = collector.render();
        assert!(output.contains("No-op"));
    }
}

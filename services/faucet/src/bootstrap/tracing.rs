//! Tracing/logging initialization

use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

/// Initialize tracing with environment-based filtering.
///
/// Default log level is `info`. Override with `RUST_LOG` environment variable.
///
/// # Examples
///
/// ```bash
/// RUST_LOG=debug cargo run
/// RUST_LOG=qaspa_faucet=trace,tower_http=debug cargo run
/// ```
pub fn init_tracing() {
    tracing_subscriber::registry()
        .with(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();
}

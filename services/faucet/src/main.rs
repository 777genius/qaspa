//! Qaspa Faucet API
//!
//! Production-ready faucet service for Qaspa Network.

// TODO: Remove these allows as the codebase matures and exports are used
#![allow(dead_code)]
#![allow(unused_imports)]
#![allow(clippy::enum_variant_names)]

use anyhow::Result;
use tracing::info;

mod api;
mod bootstrap;
mod features;
mod shared;

#[tokio::main]
async fn main() -> Result<()> {
    // 1. Initialize tracing
    bootstrap::init_tracing();

    // 2. Load configuration
    let config = bootstrap::config::AppConfig::load()?;
    info!("Configuration loaded");

    // 3. Build and start server
    bootstrap::server::run(config).await?;

    Ok(())
}

//! Async module builder
//!
//! Initializes async resources and builds the DI module.

use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use secrecy::ExposeSecret;
use tokio::time::timeout;
use tracing::{info, warn};
use zeroize::Zeroize;

use crate::bootstrap::config::AppConfig;
use crate::features::claim::infrastructure::kaspa::{KaspaNodeClient, TransactionBuilder, UtxoLockManager};
use crate::shared::domain::value_objects::WalletAddress;
use crate::shared::infrastructure::{db, redis};

/// How long UTXO locks are held before auto-expiry.
const UTXO_LOCK_DURATION: Duration = Duration::from_secs(60);

/// Timeout for Kaspa node connection attempts.
/// Prevents hanging indefinitely on unresponsive nodes.
const KASPA_CONNECT_TIMEOUT: Duration = Duration::from_secs(30);

use super::infrastructure::{
    DatabasePoolComponentParameters, RedisPoolComponentParameters,
};
use super::kaspa_registry::KaspaRegistryBuilder;
use super::module::FaucetModule;

/// Build the DI module with all dependencies initialized.
///
/// This function:
/// 1. Creates database connection pool
/// 2. Creates Redis connection pool
/// 3. Connects to all enabled Kaspa networks
/// 4. Builds the Shaku module with all components
///
/// # Errors
///
/// Returns error if any connection fails.
pub async fn build_module(config: &AppConfig) -> Result<Arc<FaucetModule>> {
    info!("Building DI module...");

    // 1. Create database connection pool
    info!("Connecting to database...");
    let db_connection = db::create_pool(&config.database)
        .await
        .context("Failed to connect to database")?;

    // 2. Create Redis connection pool
    info!("Connecting to Redis...");
    let redis_pool = redis::create_pool(&config.redis)
        .context("Failed to create Redis pool")?;

    // 3. Initialize Kaspa networks
    info!("Initializing Kaspa networks...");
    let mut registry_builder = KaspaRegistryBuilder::new();

    for (network_name, settings) in config.enabled_networks() {
        info!("Connecting to network: {}", network_name);

        // Create and connect client with timeout
        let client = KaspaNodeClient::new(&settings.rpc_url, &settings.network_id);
        match timeout(KASPA_CONNECT_TIMEOUT, client.connect()).await {
            Ok(Ok(())) => {
                // Connected successfully
            }
            Ok(Err(e)) => {
                warn!(
                    "Failed to connect to network '{}': {}. Skipping...",
                    network_name, e
                );
                continue;
            }
            Err(_) => {
                warn!(
                    "Connection to network '{}' timed out after {:?}. Skipping...",
                    network_name, KASPA_CONNECT_TIMEOUT
                );
                continue;
            }
        }

        // Create transaction builder
        let private_key_hex = settings.private_key.expose_secret();
        let mut private_key = [0u8; 32];
        if let Err(e) = hex::decode_to_slice(private_key_hex, &mut private_key) {
            warn!(
                "Invalid private key for network '{}': {}. Skipping...",
                network_name, e
            );
            // SECURITY: Zeroize partial key data before continuing
            private_key.zeroize();
            let _ = client.disconnect().await;
            continue;
        }

        let tx_builder = match TransactionBuilder::from_config(&settings.faucet_address, &private_key) {
            Ok(builder) => {
                // SECURITY: Zeroize private key from stack memory after use
                private_key.zeroize();
                builder
            }
            Err(e) => {
                // SECURITY: Zeroize private key even on error
                private_key.zeroize();
                warn!(
                    "Failed to create TX builder for network '{}': {}. Skipping...",
                    network_name, e
                );
                let _ = client.disconnect().await;
                continue;
            }
        };

        // Parse faucet address
        let faucet_address = match WalletAddress::new(&settings.faucet_address) {
            Ok(addr) => addr,
            Err(e) => {
                warn!(
                    "Invalid faucet address for network '{}': {}. Skipping...",
                    network_name, e
                );
                let _ = client.disconnect().await;
                continue;
            }
        };

        // Create UTXO lock manager for this network
        let utxo_lock_manager = Arc::new(UtxoLockManager::new(UTXO_LOCK_DURATION));

        registry_builder = registry_builder.with_network(
            network_name,
            Arc::new(client),
            Arc::new(tx_builder),
            faucet_address,
            utxo_lock_manager,
        );

        info!("Network '{}' initialized successfully", network_name);
    }

    // Validate at least one network is initialized
    // FAIL FAST: A faucet without any working networks is useless
    if registry_builder.is_empty() {
        anyhow::bail!(
            "No Kaspa networks initialized. Check network configuration and node availability. \
             At least one network must be accessible to start the faucet."
        );
    }
    info!(
        "{} Kaspa network(s) initialized successfully",
        registry_builder.network_count()
    );

    // 4. Build the module
    info!("Building FaucetModule...");

    let module = FaucetModule::builder()
        .with_component_parameters::<super::infrastructure::DatabasePoolComponent>(
            DatabasePoolComponentParameters {
                connection: Some(db_connection),
            },
        )
        .with_component_parameters::<super::infrastructure::RedisPoolComponent>(
            RedisPoolComponentParameters {
                pool: Some(redis_pool),
            },
        )
        .with_component_parameters::<super::kaspa_registry::KaspaRegistryComponent>(
            registry_builder.build(),
        )
        .build();

    info!("DI module built successfully");
    Ok(Arc::new(module))
}

//! Kaspa Node Client Implementation
//!
//! Implements KaspaNodePort using kaspa-wrpc-client.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use kaspa_addresses::Address;
use kaspa_rpc_core::api::rpc::RpcApi;
use kaspa_wrpc_client::{KaspaRpcClient, WrpcEncoding};
use tokio::sync::RwLock;
use tokio::time::timeout;
use tracing::{debug, error, info, warn};

use crate::features::claim::application::ports::{
    KaspaNodeError, KaspaNodePort, NetworkInfo, Outpoint, SignedTransaction, UtxoEntry,
};
use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

/// Default RPC timeout for all operations.
const DEFAULT_RPC_TIMEOUT: Duration = Duration::from_secs(30);

/// Timeout for connection operations.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

/// Kaspa node client using wRPC protocol.
pub struct KaspaNodeClient {
    /// RPC client instance.
    client: Arc<RwLock<Option<KaspaRpcClient>>>,
    /// RPC endpoint URL.
    url: String,
    /// Network ID (mainnet, testnet, devnet).
    network_id: String,
    /// Coinbase maturity for UTXO spendability check.
    coinbase_maturity: u64,
    /// RPC operation timeout.
    rpc_timeout: Duration,
}

impl KaspaNodeClient {
    /// Create a new client instance.
    ///
    /// Note: Call `connect()` before using other methods.
    pub fn new(url: &str, network_id: &str) -> Self {
        let coinbase_maturity = match network_id {
            "mainnet" => 100,
            "testnet" => 100,
            "devnet" | "simnet" => 100,
            _ => 100,
        };

        Self {
            client: Arc::new(RwLock::new(None)),
            url: url.to_string(),
            network_id: network_id.to_string(),
            coinbase_maturity,
            rpc_timeout: DEFAULT_RPC_TIMEOUT,
        }
    }

    /// Create a new client with custom timeout.
    pub fn with_timeout(url: &str, network_id: &str, rpc_timeout: Duration) -> Self {
        let mut client = Self::new(url, network_id);
        client.rpc_timeout = rpc_timeout;
        client
    }

    /// Connect to the Kaspa node.
    pub async fn connect(&self) -> Result<(), KaspaNodeError> {
        info!("Connecting to Kaspa node at {}", self.url);

        let client = KaspaRpcClient::new(
            WrpcEncoding::Borsh,
            Some(&self.url),
            None,
            None,
            None,
        )
        .map_err(|e| KaspaNodeError::connection_failed(e.to_string()))?;

        // Connect with timeout
        timeout(CONNECT_TIMEOUT, client.connect(None))
            .await
            .map_err(|_| KaspaNodeError::connection_failed("Connection timeout"))?
            .map_err(|e| KaspaNodeError::connection_failed(e.to_string()))?;

        // Store the connected client
        let mut guard = self.client.write().await;
        *guard = Some(client);

        info!("Connected to Kaspa node successfully");
        Ok(())
    }

    /// Disconnect from the node.
    pub async fn disconnect(&self) -> Result<(), KaspaNodeError> {
        let mut guard = self.client.write().await;
        if let Some(client) = guard.take() {
            client
                .disconnect()
                .await
                .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;
        }
        Ok(())
    }

    /// Get the underlying RPC client.
    async fn get_client(&self) -> Result<KaspaRpcClient, KaspaNodeError> {
        let guard = self.client.read().await;
        guard
            .clone()
            .ok_or_else(|| KaspaNodeError::connection_failed("Not connected"))
    }

    /// Check if a UTXO is spendable based on confirmations.
    fn is_utxo_spendable(
        &self,
        block_daa_score: u64,
        is_coinbase: bool,
        current_daa_score: u64,
    ) -> bool {
        let required_confirmations = if is_coinbase {
            self.coinbase_maturity * 2
        } else {
            10
        };
        block_daa_score + required_confirmations < current_daa_score
    }
}

#[async_trait]
impl KaspaNodePort for KaspaNodeClient {
    async fn get_utxos(&self, address: &WalletAddress) -> Result<Vec<UtxoEntry>, KaspaNodeError> {
        let client = self.get_client().await?;

        // Parse address
        let kaspa_addr = Address::try_from(address.as_str().to_string())
            .map_err(|e| KaspaNodeError::invalid_address(e.to_string()))?;

        // Get current DAA score for spendability check (with timeout)
        let dag_info = timeout(self.rpc_timeout, client.get_block_dag_info())
            .await
            .map_err(|_| KaspaNodeError::timeout("get_block_dag_info"))?
            .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;

        let current_daa_score = dag_info.virtual_daa_score;

        // Fetch UTXOs (with timeout)
        let response = timeout(self.rpc_timeout, client.get_utxos_by_addresses(vec![kaspa_addr]))
            .await
            .map_err(|_| KaspaNodeError::timeout("get_utxos_by_addresses"))?
            .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;

        debug!(
            "Fetched {} UTXOs for address {}",
            response.len(),
            address.as_str()
        );

        // Convert and filter spendable UTXOs
        let utxos: Vec<UtxoEntry> = response
            .into_iter()
            .filter(|entry| {
                self.is_utxo_spendable(
                    entry.utxo_entry.block_daa_score,
                    entry.utxo_entry.is_coinbase,
                    current_daa_score,
                )
            })
            .map(|entry| UtxoEntry {
                outpoint: Outpoint {
                    transaction_id: entry.outpoint.transaction_id.to_string(),
                    index: entry.outpoint.index,
                },
                amount: Amount::from_sompi(entry.utxo_entry.amount),
                script_public_key: entry.utxo_entry.script_public_key.script().to_vec(),
                block_daa_score: entry.utxo_entry.block_daa_score,
                is_coinbase: entry.utxo_entry.is_coinbase,
            })
            .collect();

        debug!("Found {} spendable UTXOs", utxos.len());
        Ok(utxos)
    }

    async fn get_balance(&self, address: &WalletAddress) -> Result<Amount, KaspaNodeError> {
        let client = self.get_client().await?;

        let kaspa_addr = Address::try_from(address.as_str().to_string())
            .map_err(|e| KaspaNodeError::invalid_address(e.to_string()))?;

        let response = timeout(
            self.rpc_timeout,
            client.get_balances_by_addresses(vec![kaspa_addr]),
        )
        .await
        .map_err(|_| KaspaNodeError::timeout("get_balances_by_addresses"))?
        .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;

        let balance = match response.first() {
            Some(entry) => {
                match entry.balance {
                    Some(b) => b,
                    None => {
                        // Balance field is None - this is unexpected but treat as 0
                        warn!(
                            "Balance field is None for address {} - treating as 0",
                            address.as_str()
                        );
                        0
                    }
                }
            }
            None => {
                // No response entry - address might not exist or no UTXOs
                debug!(
                    "No balance entry returned for address {} - treating as 0",
                    address.as_str()
                );
                0
            }
        };

        debug!(
            "Balance for {}: {} SOMPI",
            address.as_str(),
            balance
        );

        Ok(Amount::from_sompi(balance))
    }

    async fn submit_transaction(
        &self,
        tx: SignedTransaction,
    ) -> Result<TransactionId, KaspaNodeError> {
        let client = self.get_client().await?;

        // Deserialize the transaction
        let transaction: kaspa_consensus_core::tx::Transaction = bincode::deserialize(&tx.raw)
            .map_err(|e| KaspaNodeError::transaction_build_failed(e.to_string()))?;

        info!("Submitting transaction: {}", tx.id);

        // Submit the transaction (with timeout)
        let tx_id_hash = timeout(
            self.rpc_timeout,
            client.submit_transaction((&transaction).into(), false),
        )
        .await
        .map_err(|_| KaspaNodeError::timeout("submit_transaction"))?
        .map_err(|e| {
            error!("Transaction submission failed: {}", e);
            KaspaNodeError::transaction_rejected(e.to_string())
        })?;

        let tx_id = tx_id_hash.to_string();
        info!("Transaction submitted successfully: {}", tx_id);

        Ok(TransactionId::new_unchecked(tx_id))
    }

    async fn get_network_info(&self) -> Result<NetworkInfo, KaspaNodeError> {
        let client = self.get_client().await?;

        let info = timeout(self.rpc_timeout, client.get_info())
            .await
            .map_err(|_| KaspaNodeError::timeout("get_info"))?
            .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;

        let dag_info = timeout(self.rpc_timeout, client.get_block_dag_info())
            .await
            .map_err(|_| KaspaNodeError::timeout("get_block_dag_info"))?
            .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;

        Ok(NetworkInfo {
            network_id: dag_info.network.to_string(),
            is_synced: info.is_synced,
            block_count: dag_info.block_count,
            header_count: dag_info.header_count,
        })
    }

    async fn is_healthy(&self) -> bool {
        // Health check timeout - increased from 5s to 15s to reduce false negatives
        // on slow but operational nodes. Must be less than RPC_TIMEOUT (30s).
        let health_timeout = Duration::from_secs(15);
        match timeout(health_timeout, self.get_network_info()).await {
            Ok(Ok(info)) => {
                if !info.is_synced {
                    warn!("Kaspa node is not synced");
                    return false;
                }
                true
            }
            Ok(Err(e)) => {
                error!("Health check failed: {}", e);
                false
            }
            Err(_) => {
                error!("Health check timed out");
                false
            }
        }
    }

    async fn disconnect(&self) -> Result<(), KaspaNodeError> {
        let mut guard = self.client.write().await;
        if let Some(client) = guard.take() {
            client
                .disconnect()
                .await
                .map_err(|e| KaspaNodeError::rpc_error(e.to_string()))?;
            info!("Disconnected from Kaspa node at {}", self.url);
        }
        Ok(())
    }
}

impl std::fmt::Debug for KaspaNodeClient {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("KaspaNodeClient")
            .field("url", &self.url)
            .field("network_id", &self.network_id)
            .field("coinbase_maturity", &self.coinbase_maturity)
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_client_creation() {
        let client = KaspaNodeClient::new("ws://localhost:16210", "devnet");
        assert_eq!(client.network_id, "devnet");
        assert_eq!(client.coinbase_maturity, 100);
    }

    #[test]
    fn test_utxo_spendability_regular() {
        let client = KaspaNodeClient::new("ws://localhost:16210", "devnet");

        // Regular UTXO with enough confirmations
        assert!(client.is_utxo_spendable(1000, false, 1020));

        // Regular UTXO without enough confirmations
        assert!(!client.is_utxo_spendable(1000, false, 1005));
    }

    #[test]
    fn test_utxo_spendability_coinbase() {
        let client = KaspaNodeClient::new("ws://localhost:16210", "devnet");

        // Coinbase needs 2x maturity (200 blocks for devnet)
        assert!(client.is_utxo_spendable(1000, true, 1300));

        // Not mature yet
        assert!(!client.is_utxo_spendable(1000, true, 1100));
    }
}

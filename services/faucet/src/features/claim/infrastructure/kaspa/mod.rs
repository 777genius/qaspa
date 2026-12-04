//! Kaspa node infrastructure
//!
//! Contains wRPC client implementation, transaction builder, and client factory.
//!
//! # Components
//!
//! - `KaspaNodeClient` - Implements `KaspaNodePort` using kaspa-wrpc-client
//! - `TransactionBuilder` - Builds and signs transactions for faucet payouts
//! - `KaspaClientFactory` - Factory for managing clients per network
//! - `UtxoLockManager` - Prevents double-spend by locking UTXOs during transactions

mod client;
mod factory;
mod tx_builder;
mod utxo_lock;

pub use client::KaspaNodeClient;
pub use factory::KaspaClientFactory;
pub use tx_builder::{TransactionBuilder, TransactionBuilderError};
pub use utxo_lock::{UtxoLockError, UtxoLockGuard, UtxoLockManager};

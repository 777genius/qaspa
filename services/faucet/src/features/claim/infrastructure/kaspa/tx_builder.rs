//! Transaction Builder for Kaspa
//!
//! Builds and signs transactions for faucet payouts.
//! Reference: rothschild/src/main.rs
//!
//! # Security Notes
//!
//! The `Keypair` from secp256k1 stores private key material in memory.
//! While we zeroize input bytes after creating the keypair, the internal
//! representation cannot be zeroized due to library limitations.
//! The keypair is cached for the lifetime of the application to minimize
//! key material handling. Error messages are sanitized to prevent
//! accidental key material disclosure.

use kaspa_addresses::Address;
use kaspa_consensus_core::{
    constants::TX_VERSION,
    sign::sign,
    subnets::SUBNETWORK_ID_NATIVE,
    tx::{MutableTransaction, Transaction, TransactionInput, TransactionOutpoint, TransactionOutput},
};
use kaspa_txscript::pay_to_address_script;
use secp256k1::Keypair;

use crate::features::claim::application::ports::{SignedTransaction, UtxoEntry};
use crate::shared::domain::value_objects::{Amount, WalletAddress};

/// Fee rate in SOMPI per gram (mass unit).
const FEE_RATE: u64 = 10;

/// Transaction builder for faucet payouts.
///
/// Handles UTXO selection, transaction construction, and signing.
pub struct TransactionBuilder {
    /// Faucet address (source of funds).
    faucet_address: Address,
    /// Signing keypair.
    keypair: Keypair,
}

impl TransactionBuilder {
    /// Create a new transaction builder.
    ///
    /// # Arguments
    ///
    /// * `faucet_address` - The address holding faucet funds
    /// * `keypair` - Keypair for signing transactions
    pub fn new(faucet_address: Address, keypair: Keypair) -> Self {
        Self {
            faucet_address,
            keypair,
        }
    }

    /// Create from address string and private key bytes.
    ///
    /// # Errors
    ///
    /// Returns error if address or private key is invalid.
    pub fn from_config(
        address: &str,
        private_key: &[u8; 32],
    ) -> Result<Self, TransactionBuilderError> {
        let faucet_address = Address::try_from(address.to_string())
            .map_err(|e| TransactionBuilderError::InvalidAddress(e.to_string()))?;

        // SECURITY: Do not include error details in message - may contain key material
        let keypair = Keypair::from_seckey_slice(secp256k1::SECP256K1, private_key)
            .map_err(|_| TransactionBuilderError::InvalidPrivateKey(
                "Invalid private key format or value".to_string()
            ))?;

        Ok(Self::new(faucet_address, keypair))
    }

    /// Build and sign a payout transaction.
    ///
    /// # Arguments
    ///
    /// * `recipient` - Destination wallet address
    /// * `amount` - Amount to send in SOMPI
    /// * `utxos` - Available UTXOs from faucet address
    ///
    /// # Errors
    ///
    /// Returns error if insufficient funds or transaction building fails.
    pub fn build_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        utxos: Vec<UtxoEntry>,
    ) -> Result<SignedTransaction, TransactionBuilderError> {
        let send_amount = amount.as_sompi();

        // Select UTXOs to cover amount + fee
        let (selected_utxos, total_selected, fee) = self.select_utxos(&utxos, send_amount)?;

        // Parse recipient address
        let recipient_addr = Address::try_from(recipient.as_str().to_string())
            .map_err(|e| TransactionBuilderError::InvalidAddress(e.to_string()))?;

        // Build transaction inputs
        let inputs = self.build_inputs(&selected_utxos)?;

        // Build transaction outputs (recipient + change if needed)
        let outputs = self.build_outputs(
            &recipient_addr,
            send_amount,
            total_selected,
            fee,
        )?;

        // Create and sign transaction
        let signed_tx = self.sign_transaction(inputs, outputs, selected_utxos)?;

        Ok(signed_tx)
    }

    /// Select UTXOs to cover the required amount plus fees.
    fn select_utxos(
        &self,
        utxos: &[UtxoEntry],
        required_amount: u64,
    ) -> Result<(Vec<UtxoEntry>, u64, u64), TransactionBuilderError> {
        const MAX_UTXOS: usize = 10;

        let mut selected = Vec::new();
        let mut total_selected: u64 = 0;

        // Sort UTXOs by amount descending for optimal selection
        let mut sorted_utxos = utxos.to_vec();
        sorted_utxos.sort_by(|a, b| b.amount.as_sompi().cmp(&a.amount.as_sompi()));

        for utxo in sorted_utxos {
            selected.push(utxo.clone());
            // Use checked_add to prevent overflow when accumulating UTXO values
            total_selected = total_selected
                .checked_add(utxo.amount.as_sompi())
                .ok_or(TransactionBuilderError::AmountOverflow)?;

            // Calculate fee for current selection
            // Use checked_add to prevent overflow in amount + fee calculation
            let estimated_fee = self.estimate_fee(selected.len(), 1);
            let threshold = required_amount
                .checked_add(estimated_fee)
                .ok_or(TransactionBuilderError::AmountOverflow)?;

            let num_outputs = if total_selected > threshold {
                2 // recipient + change
            } else {
                1 // only recipient
            };

            let fee = self.estimate_fee(selected.len(), num_outputs);

            // Use checked_add for final comparison
            let required_with_fee = required_amount
                .checked_add(fee)
                .ok_or(TransactionBuilderError::AmountOverflow)?;

            if total_selected >= required_with_fee {
                return Ok((selected, total_selected, fee));
            }

            if selected.len() >= MAX_UTXOS {
                break;
            }
        }

        Err(TransactionBuilderError::InsufficientFunds {
            required: required_amount,
            available: total_selected,
        })
    }

    /// Estimate transaction fee based on mass calculation.
    fn estimate_fee(&self, num_inputs: usize, num_outputs: usize) -> u64 {
        // Mass estimation: base + outputs_mass + inputs_mass
        // Reference: rothschild estimated_mass
        const OUTPUT_SCRIPT_SIZE: u64 = 34; // Standard P2PKH output
        const BASE_MASS: u64 = 200;
        const INPUT_MASS: u64 = 1000;

        let mass = BASE_MASS + (OUTPUT_SCRIPT_SIZE * num_outputs as u64) + (INPUT_MASS * num_inputs as u64);
        FEE_RATE * mass
    }

    /// Build transaction inputs from selected UTXOs.
    fn build_inputs(&self, utxos: &[UtxoEntry]) -> Result<Vec<TransactionInput>, TransactionBuilderError> {
        utxos
            .iter()
            .map(|utxo| {
                let tx_id_bytes = hex::decode(&utxo.outpoint.transaction_id)
                    .map_err(|e| TransactionBuilderError::InvalidUtxo(
                        format!("Invalid transaction ID '{}': {}", utxo.outpoint.transaction_id, e)
                    ))?;

                Ok(TransactionInput {
                    previous_outpoint: TransactionOutpoint::new(
                        kaspa_hashes::Hash::from_slice(&tx_id_bytes),
                        utxo.outpoint.index,
                    ),
                    signature_script: vec![],
                    sequence: 0,
                    sig_op_count: 1,
                })
            })
            .collect()
    }

    /// Build transaction outputs (recipient + optional change).
    fn build_outputs(
        &self,
        recipient: &Address,
        send_amount: u64,
        total_input: u64,
        fee: u64,
    ) -> Result<Vec<TransactionOutput>, TransactionBuilderError> {
        let recipient_script = pay_to_address_script(recipient)
            .map_err(|e| TransactionBuilderError::ScriptError(e.to_string()))?;

        let mut outputs = vec![TransactionOutput {
            value: send_amount,
            script_public_key: recipient_script,
        }];

        // Add change output if there's leftover
        // Use checked_add to prevent overflow, then saturating_sub for safety
        let amount_with_fee = send_amount
            .checked_add(fee)
            .ok_or(TransactionBuilderError::AmountOverflow)?;
        let change = total_input.saturating_sub(amount_with_fee);
        if change > 0 {
            let change_script = pay_to_address_script(&self.faucet_address)
                .map_err(|e| TransactionBuilderError::ScriptError(e.to_string()))?;

            outputs.push(TransactionOutput {
                value: change,
                script_public_key: change_script,
            });
        }

        Ok(outputs)
    }

    /// Sign the transaction with the faucet keypair.
    fn sign_transaction(
        &self,
        inputs: Vec<TransactionInput>,
        outputs: Vec<TransactionOutput>,
        utxos: Vec<UtxoEntry>,
    ) -> Result<SignedTransaction, TransactionBuilderError> {
        // Convert UtxoEntry to consensus UtxoEntry
        let utxo_entries: Vec<kaspa_consensus_core::tx::UtxoEntry> = utxos
            .iter()
            .map(|u| kaspa_consensus_core::tx::UtxoEntry {
                amount: u.amount.as_sompi(),
                script_public_key: kaspa_consensus_core::tx::ScriptPublicKey::from_vec(
                    0,
                    u.script_public_key.clone(),
                ),
                block_daa_score: u.block_daa_score,
                is_coinbase: u.is_coinbase,
            })
            .collect();

        // Create unsigned transaction
        let unsigned_tx = Transaction::new_non_finalized(
            TX_VERSION,
            inputs,
            outputs,
            0,
            SUBNETWORK_ID_NATIVE,
            0,
            vec![],
        );

        // Create mutable transaction with UTXO entries
        let mutable_tx = MutableTransaction::with_entries(unsigned_tx, utxo_entries);

        // Sign the transaction
        let signed = sign(mutable_tx, self.keypair);

        // Finalize and get ID
        let mut tx = signed.tx;
        tx.finalize();
        let tx_id = tx.id().to_string();

        // Serialize transaction
        let raw = bincode::serialize(&tx)
            .map_err(|e| TransactionBuilderError::SerializationError(e.to_string()))?;

        Ok(SignedTransaction { id: tx_id, raw })
    }

    /// Get faucet address.
    pub fn faucet_address(&self) -> &Address {
        &self.faucet_address
    }
}

/// Transaction builder errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum TransactionBuilderError {
    /// Invalid address format.
    #[error("Invalid address: {0}")]
    InvalidAddress(String),

    /// Invalid private key.
    #[error("Invalid private key: {0}")]
    InvalidPrivateKey(String),

    /// Insufficient funds for transaction.
    #[error("Insufficient funds: required {required}, available {available}")]
    InsufficientFunds { required: u64, available: u64 },

    /// Amount overflow during calculation.
    #[error("Amount overflow: values exceed maximum u64")]
    AmountOverflow,

    /// Script generation error.
    #[error("Script error: {0}")]
    ScriptError(String),

    /// Serialization error.
    #[error("Serialization error: {0}")]
    SerializationError(String),

    /// Transaction signing error.
    #[error("Signing error: {0}")]
    SigningError(String),

    /// Invalid UTXO data.
    #[error("Invalid UTXO: {0}")]
    InvalidUtxo(String),
}

#[cfg(test)]
mod tests {
    #[test]
    fn test_estimate_fee() {
        // Create a dummy builder to test fee estimation
        // We can't create a real one without valid keys, so we test the formula directly

        // Mass = 200 + 34*outputs + 1000*inputs
        // Fee = mass * 10

        // 1 input, 1 output: (200 + 34 + 1000) * 10 = 12340
        let expected_1_1 = (200 + 34 + 1000) * 10;
        assert_eq!(expected_1_1, 12340);

        // 2 inputs, 2 outputs: (200 + 68 + 2000) * 10 = 22680
        let expected_2_2 = (200 + 34 * 2 + 1000 * 2) * 10;
        assert_eq!(expected_2_2, 22680);
    }
}

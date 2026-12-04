//! Pending Transaction Repository
//!
//! Implements WAL (Write-Ahead Log) pattern for transaction persistence.
//! Records pending transactions BEFORE submitting to blockchain,
//! allowing recovery if DB persistence fails after submission.

use std::sync::Arc;

use async_trait::async_trait;
use sea_orm::prelude::Expr;
use sea_orm::*;
use shaku::{Component, Interface};
use uuid::Uuid;

use super::pending_tx_entity::{ActiveModel, Column, Entity};
use crate::shared::infrastructure::db::DatabasePool;

/// Pending transaction data.
#[derive(Debug, Clone)]
pub struct PendingTx {
    pub id: Uuid,
    pub claim_id: Uuid,
    pub tx_id: String,
    pub status: String,
}

/// Pending transaction repository errors.
#[derive(Debug, thiserror::Error)]
pub enum PendingTxError {
    #[error("Database error: {0}")]
    Database(String),

    #[error("Transaction already exists for this claim")]
    AlreadyExists,
}

/// Repository trait for pending transaction persistence.
#[async_trait]
pub trait PendingTxRepository: Interface + Send + Sync {
    /// Log a pending transaction BEFORE submitting to blockchain.
    ///
    /// This creates a record that can be used for recovery if the
    /// claim persistence fails after the transaction is submitted.
    async fn log_pending(&self, claim_id: Uuid, tx_id: &str) -> Result<(), PendingTxError>;

    /// Find pending transaction for a claim.
    ///
    /// Used during recovery to check if a transaction was already sent.
    async fn find_by_claim_id(&self, claim_id: Uuid) -> Result<Option<PendingTx>, PendingTxError>;

    /// Confirm transaction was successful.
    ///
    /// Called after both the transaction and claim are persisted successfully.
    async fn confirm(&self, claim_id: Uuid) -> Result<(), PendingTxError>;
}

/// SeaORM implementation of PendingTxRepository.
#[derive(Component)]
#[shaku(interface = PendingTxRepository)]
pub struct SeaOrmPendingTxRepository {
    #[shaku(inject)]
    db: Arc<dyn DatabasePool>,
}

#[async_trait]
impl PendingTxRepository for SeaOrmPendingTxRepository {
    async fn log_pending(&self, claim_id: Uuid, tx_id: &str) -> Result<(), PendingTxError> {
        let model = ActiveModel {
            id: Set(Uuid::new_v4()),
            claim_id: Set(claim_id),
            tx_id: Set(tx_id.to_string()),
            status: Set("pending".to_string()),
            created_at: Set(chrono::Utc::now().into()),
            confirmed_at: Set(None),
        };

        let result = Entity::insert(model)
            .exec_without_returning(self.db.connection())
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(e) => {
                let err_str = e.to_string();
                // Check for unique violation
                if err_str.contains("duplicate")
                    || err_str.contains("unique")
                    || err_str.contains("23505")
                {
                    Err(PendingTxError::AlreadyExists)
                } else {
                    Err(PendingTxError::Database(err_str))
                }
            }
        }
    }

    async fn find_by_claim_id(&self, claim_id: Uuid) -> Result<Option<PendingTx>, PendingTxError> {
        let result = Entity::find()
            .filter(Column::ClaimId.eq(claim_id))
            .one(self.db.connection())
            .await
            .map_err(|e| PendingTxError::Database(e.to_string()))?;

        Ok(result.map(|m| PendingTx {
            id: m.id,
            claim_id: m.claim_id,
            tx_id: m.tx_id,
            status: m.status,
        }))
    }

    async fn confirm(&self, claim_id: Uuid) -> Result<(), PendingTxError> {
        use sea_orm::sea_query::IntoCondition;

        Entity::update_many()
            .filter(Column::ClaimId.eq(claim_id))
            .col_expr(Column::Status, Expr::value("confirmed").into())
            .col_expr(Column::ConfirmedAt, Expr::current_timestamp().into())
            .exec(self.db.connection())
            .await
            .map_err(|e| PendingTxError::Database(e.to_string()))?;

        Ok(())
    }
}

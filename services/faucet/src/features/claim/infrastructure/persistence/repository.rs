//! Claim Repository Implementation (SeaORM)

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use sea_orm::*;
use sea_orm::sea_query::OnConflict;
use shaku::Component;

use crate::features::claim::domain::{
    Claim, ClaimId, ClaimRepository, ClaimRepositoryError, ClaimStatus,
};
use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};
use crate::shared::infrastructure::db::DatabasePool;

use super::entity::{ActiveModel, Column, Entity};

/// SeaORM implementation of ClaimRepository.
#[derive(Component)]
#[shaku(interface = ClaimRepository)]
pub struct SeaOrmClaimRepository {
    #[shaku(inject)]
    db: Arc<dyn DatabasePool>,
}

impl SeaOrmClaimRepository {
    /// Create a new repository instance.
    ///
    /// This constructor is used for testing or when not using Shaku DI.
    pub fn new(db: Arc<dyn DatabasePool>) -> Self {
        Self { db }
    }
}

#[async_trait]
impl ClaimRepository for SeaOrmClaimRepository {
    async fn save(&self, claim: &Claim) -> Result<(), ClaimRepositoryError> {
        // Safely convert u64 to i64, rejecting amounts that would overflow
        let amount_i64 = i64::try_from(claim.amount().as_sompi()).map_err(|_| {
            ClaimRepositoryError::serialization(format!(
                "Amount {} exceeds maximum storable value",
                claim.amount().as_sompi()
            ))
        })?;

        let model = ActiveModel {
            id: Set(*claim.id().as_uuid()),
            wallet_address: Set(claim.wallet_address().to_string()),
            amount: Set(amount_i64),
            network: Set(claim.network().to_string()),
            transaction_id: Set(claim.transaction_id().map(|t| t.to_string())),
            status: Set(claim.status().as_str().to_string()),
            status_reason: Set(claim.failure_reason().map(String::from)),
            ip_address: Set(claim.ip_address().to_string()),
            idempotency_key: Set(claim.idempotency_key().map(String::from)),
            created_at: Set(claim.created_at().into()),
            updated_at: Set(claim.updated_at().into()),
            completed_at: Set(claim.completed_at().map(Into::into)),
        };

        // Upsert: insert or update on conflict
        let result = Entity::insert(model)
            .on_conflict(
                OnConflict::column(Column::Id)
                    .update_columns([
                        Column::TransactionId,
                        Column::Status,
                        Column::StatusReason,
                        Column::UpdatedAt,
                        Column::CompletedAt,
                    ])
                    .to_owned(),
            )
            .exec_without_returning(self.db.connection())
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(e) => {
                let err_str = e.to_string();
                // Check for PostgreSQL unique violation (code 23505)
                // The error message format varies depending on DbErr variant (Query, Exec, etc.)
                // but typically contains the code or "duplicate key" with constraint name
                if err_str.contains("23505")
                    || (err_str.contains("duplicate key") && err_str.contains("idempotency_key"))
                {
                    Err(ClaimRepositoryError::DuplicateIdempotencyKey)
                } else {
                    Err(ClaimRepositoryError::query(err_str))
                }
            }
        }
    }

    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimRepositoryError> {
        let result = Entity::find_by_id(*id.as_uuid())
            .one(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        match result {
            Some(model) => Ok(Some(model_to_domain(model)?)),
            None => Ok(None),
        }
    }

    async fn find_by_idempotency_key(
        &self,
        key: &str,
    ) -> Result<Option<Claim>, ClaimRepositoryError> {
        let result = Entity::find()
            .filter(Column::IdempotencyKey.eq(key))
            .one(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        match result {
            Some(model) => Ok(Some(model_to_domain(model)?)),
            None => Ok(None),
        }
    }

    async fn find_by_address(
        &self,
        address: &WalletAddress,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimRepositoryError> {
        let results = Entity::find()
            .filter(Column::WalletAddress.eq(address.as_str()))
            .order_by_desc(Column::CreatedAt)
            .limit(limit as u64)
            .all(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        results.into_iter().map(model_to_domain).collect()
    }

    async fn count_by_ip_since(
        &self,
        ip: IpAddr,
        since: DateTime<Utc>,
    ) -> Result<u32, ClaimRepositoryError> {
        let count = Entity::find()
            .filter(Column::IpAddress.eq(ip.to_string()))
            .filter(Column::CreatedAt.gte(since))
            .filter(Column::Status.ne("rejected"))
            .count(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        Ok(count as u32)
    }

    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        since: DateTime<Utc>,
    ) -> Result<u32, ClaimRepositoryError> {
        let count = Entity::find()
            .filter(Column::WalletAddress.eq(address.as_str()))
            .filter(Column::CreatedAt.gte(since))
            .filter(Column::Status.ne("rejected"))
            .count(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        Ok(count as u32)
    }

    async fn get_recent_claims(
        &self,
        network: &str,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimRepositoryError> {
        let results = Entity::find()
            .filter(Column::Network.eq(network))
            .order_by_desc(Column::CreatedAt)
            .limit(limit as u64)
            .all(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        results.into_iter().map(model_to_domain).collect()
    }

    async fn count_claims_today(&self, network: &str) -> Result<u64, ClaimRepositoryError> {
        // Create today's midnight timestamp
        // and_hms_opt(0, 0, 0) should always succeed for valid date,
        // but we use unwrap_or_else for robustness
        let today_naive = Utc::now().date_naive();
        let today_start = today_naive
            .and_hms_opt(0, 0, 0)
            .unwrap_or_else(|| {
                tracing::warn!("Failed to create midnight timestamp for {:?}", today_naive);
                // Fallback: use current time minus one day as worst-case
                chrono::NaiveTime::from_hms_opt(0, 0, 0)
                    .map(|t| today_naive.and_time(t))
                    .unwrap_or_else(|| today_naive.and_time(chrono::NaiveTime::MIN))
            })
            .and_utc();

        let count = Entity::find()
            .filter(Column::Network.eq(network))
            .filter(Column::CreatedAt.gte(today_start))
            .count(self.db.connection())
            .await
            .map_err(|e| ClaimRepositoryError::query(e.to_string()))?;

        Ok(count)
    }
}

/// Convert database model to domain entity.
fn model_to_domain(
    model: super::entity::Model,
) -> Result<Claim, ClaimRepositoryError> {
    let network = NetworkId::from_string(&model.network).ok_or_else(|| {
        ClaimRepositoryError::serialization(format!("Invalid network: {}", model.network))
    })?;

    let status = ClaimStatus::parse(&model.status).ok_or_else(|| {
        ClaimRepositoryError::serialization(format!("Invalid status: {}", model.status))
    })?;

    let ip_address: IpAddr = model
        .ip_address
        .parse()
        .map_err(|_| ClaimRepositoryError::serialization("Invalid IP address"))?;

    let transaction_id = model
        .transaction_id
        .map(TransactionId::new_unchecked);

    // Safely convert i64 to u64, rejecting negative values (data corruption indicator)
    let amount = u64::try_from(model.amount).map_err(|_| {
        ClaimRepositoryError::serialization(format!(
            "Negative amount {} in database (data corruption)",
            model.amount
        ))
    })?;

    Ok(Claim::reconstruct(
        ClaimId::from_uuid(model.id),
        WalletAddress::new_unchecked(model.wallet_address),
        Amount::from_sompi(amount),
        network,
        status,
        ip_address,
        transaction_id,
        model.status_reason,
        model.created_at.with_timezone(&Utc),
        model.updated_at.with_timezone(&Utc),
        model.completed_at.map(|dt| dt.with_timezone(&Utc)),
        model.idempotency_key,
    ))
}

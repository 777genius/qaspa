//! Claim repository trait (Port)

use std::net::IpAddr;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use shaku::Interface;

use crate::shared::domain::value_objects::WalletAddress;

use super::claim::Claim;
use super::claim_id::ClaimId;

/// Repository trait for claim persistence.
///
/// This is a domain port - implementations are in infrastructure layer.
#[async_trait]
pub trait ClaimRepository: Interface + Send + Sync {
    /// Save a new claim or update existing one.
    async fn save(&self, claim: &Claim) -> Result<(), ClaimRepositoryError>;

    /// Find claim by ID.
    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimRepositoryError>;

    /// Find claim by idempotency key.
    ///
    /// Used to prevent duplicate claims from the same request.
    async fn find_by_idempotency_key(
        &self,
        key: &str,
    ) -> Result<Option<Claim>, ClaimRepositoryError>;

    /// Find claims by wallet address.
    async fn find_by_address(
        &self,
        address: &WalletAddress,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimRepositoryError>;

    /// Count claims from IP address within time window.
    async fn count_by_ip_since(
        &self,
        ip: IpAddr,
        since: DateTime<Utc>,
    ) -> Result<u32, ClaimRepositoryError>;

    /// Count claims for address within time window.
    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        since: DateTime<Utc>,
    ) -> Result<u32, ClaimRepositoryError>;

    /// Get recent claims for a network (for status/metrics).
    async fn get_recent_claims(
        &self,
        network: &str,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimRepositoryError>;

    /// Count total claims for a network today.
    async fn count_claims_today(&self, network: &str) -> Result<u64, ClaimRepositoryError>;
}

/// Repository error type.
#[derive(Debug, thiserror::Error)]
pub enum ClaimRepositoryError {
    /// Database connection error
    #[error("Database connection error: {0}")]
    Connection(String),

    /// Query execution error
    #[error("Query error: {0}")]
    Query(String),

    /// Serialization/deserialization error
    #[error("Serialization error: {0}")]
    Serialization(String),

    /// Entity not found
    #[error("Claim not found: {0}")]
    NotFound(String),

    /// Duplicate idempotency key - claim already exists with this key.
    ///
    /// This can happen during race conditions when two requests with
    /// the same idempotency key are processed concurrently.
    #[error("Duplicate idempotency key")]
    DuplicateIdempotencyKey,
}

impl ClaimRepositoryError {
    pub fn connection(msg: impl Into<String>) -> Self {
        Self::Connection(msg.into())
    }

    pub fn query(msg: impl Into<String>) -> Self {
        Self::Query(msg.into())
    }

    pub fn serialization(msg: impl Into<String>) -> Self {
        Self::Serialization(msg.into())
    }

    pub fn not_found(id: impl Into<String>) -> Self {
        Self::NotFound(id.into())
    }

    /// Check if this is a duplicate idempotency key error.
    pub fn is_duplicate_idempotency(&self) -> bool {
        matches!(self, Self::DuplicateIdempotencyKey)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_creation() {
        let err = ClaimRepositoryError::connection("Failed to connect");
        assert!(err.to_string().contains("connection"));

        let err = ClaimRepositoryError::not_found("claim-123");
        assert!(err.to_string().contains("claim-123"));
    }
}

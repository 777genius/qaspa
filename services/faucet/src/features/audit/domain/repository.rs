//! Audit repository trait (Port)

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use shaku::Interface;

use super::audit_action::AuditAction;
use super::audit_entry::{AuditEntry, AuditEntryId, EntityType};

/// Repository trait for audit log persistence.
///
/// This is a domain port - implementations are in infrastructure layer.
#[async_trait]
pub trait AuditRepository: Interface + Send + Sync {
    /// Save a new audit entry.
    async fn save(&self, entry: &AuditEntry) -> Result<(), AuditRepositoryError>;

    /// Find audit entry by ID.
    async fn find_by_id(
        &self,
        id: &AuditEntryId,
    ) -> Result<Option<AuditEntry>, AuditRepositoryError>;

    /// Find entries by entity.
    async fn find_by_entity(
        &self,
        entity_type: &EntityType,
        entity_id: &str,
        limit: u32,
    ) -> Result<Vec<AuditEntry>, AuditRepositoryError>;

    /// Find entries by action.
    async fn find_by_action(
        &self,
        action: AuditAction,
        since: Option<DateTime<Utc>>,
        limit: u32,
    ) -> Result<Vec<AuditEntry>, AuditRepositoryError>;

    /// Get recent entries.
    async fn get_recent(&self, limit: u32) -> Result<Vec<AuditEntry>, AuditRepositoryError>;

    /// Count entries by action within time window.
    async fn count_by_action_since(
        &self,
        action: AuditAction,
        since: DateTime<Utc>,
    ) -> Result<u64, AuditRepositoryError>;
}

/// Repository error type.
#[derive(Debug, thiserror::Error)]
pub enum AuditRepositoryError {
    /// Database connection error
    #[error("Database connection error: {0}")]
    Connection(String),

    /// Query execution error
    #[error("Query error: {0}")]
    Query(String),

    /// Serialization/deserialization error
    #[error("Serialization error: {0}")]
    Serialization(String),
}

impl AuditRepositoryError {
    pub fn connection(msg: impl Into<String>) -> Self {
        Self::Connection(msg.into())
    }

    pub fn query(msg: impl Into<String>) -> Self {
        Self::Query(msg.into())
    }

    pub fn serialization(msg: impl Into<String>) -> Self {
        Self::Serialization(msg.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_creation() {
        let err = AuditRepositoryError::connection("Failed to connect");
        assert!(err.to_string().contains("connection"));

        let err = AuditRepositoryError::query("Invalid query");
        assert!(err.to_string().contains("query"));
    }
}

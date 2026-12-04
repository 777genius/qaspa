//! Audit entry entity

use std::collections::HashMap;
use std::net::IpAddr;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use uuid::Uuid;

use super::audit_action::AuditAction;

/// Unique identifier for an audit entry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct AuditEntryId(Uuid);

impl AuditEntryId {
    /// Generate a new unique ID.
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }

    /// Create from existing UUID.
    pub fn from_uuid(uuid: Uuid) -> Self {
        Self(uuid)
    }

    /// Get the underlying UUID.
    pub fn as_uuid(&self) -> &Uuid {
        &self.0
    }
}

impl Default for AuditEntryId {
    fn default() -> Self {
        Self::new()
    }
}

impl std::fmt::Display for AuditEntryId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

/// Entity type being audited.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum EntityType {
    Claim,
    Transaction,
    System,
}

impl EntityType {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Claim => "claim",
            Self::Transaction => "transaction",
            Self::System => "system",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "claim" => Some(Self::Claim),
            "transaction" => Some(Self::Transaction),
            "system" => Some(Self::System),
            _ => None,
        }
    }
}

impl std::fmt::Display for EntityType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

/// Audit log entry.
///
/// Immutable record of an audited action.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    /// Unique entry identifier
    id: AuditEntryId,
    /// Action that was performed
    action: AuditAction,
    /// Type of entity involved
    entity_type: EntityType,
    /// Entity ID (e.g., claim ID, transaction ID)
    entity_id: Option<String>,
    /// IP address of the requester
    ip_address: Option<IpAddr>,
    /// Additional metadata (JSON)
    metadata: HashMap<String, JsonValue>,
    /// Entry creation timestamp
    created_at: DateTime<Utc>,
}

impl AuditEntry {
    /// Create a new audit entry.
    pub fn new(action: AuditAction, entity_type: EntityType) -> Self {
        Self {
            id: AuditEntryId::new(),
            action,
            entity_type,
            entity_id: None,
            ip_address: None,
            metadata: HashMap::new(),
            created_at: Utc::now(),
        }
    }

    /// Reconstruct from persistence.
    pub fn reconstruct(
        id: AuditEntryId,
        action: AuditAction,
        entity_type: EntityType,
        entity_id: Option<String>,
        ip_address: Option<IpAddr>,
        metadata: HashMap<String, JsonValue>,
        created_at: DateTime<Utc>,
    ) -> Self {
        Self {
            id,
            action,
            entity_type,
            entity_id,
            ip_address,
            metadata,
            created_at,
        }
    }

    /// Set entity ID.
    pub fn with_entity_id(mut self, entity_id: impl Into<String>) -> Self {
        self.entity_id = Some(entity_id.into());
        self
    }

    /// Set IP address.
    pub fn with_ip_address(mut self, ip: IpAddr) -> Self {
        self.ip_address = Some(ip);
        self
    }

    /// Add metadata field.
    pub fn with_metadata(mut self, key: impl Into<String>, value: impl Serialize) -> Self {
        if let Ok(json_value) = serde_json::to_value(value) {
            self.metadata.insert(key.into(), json_value);
        }
        self
    }

    // === Getters ===

    pub fn id(&self) -> &AuditEntryId {
        &self.id
    }

    pub fn action(&self) -> AuditAction {
        self.action
    }

    pub fn entity_type(&self) -> &EntityType {
        &self.entity_type
    }

    pub fn entity_id(&self) -> Option<&str> {
        self.entity_id.as_deref()
    }

    pub fn ip_address(&self) -> Option<IpAddr> {
        self.ip_address
    }

    pub fn metadata(&self) -> &HashMap<String, JsonValue> {
        &self.metadata
    }

    pub fn created_at(&self) -> DateTime<Utc> {
        self.created_at
    }
}

/// Builder for creating audit entries with a fluent API.
pub struct AuditEntryBuilder {
    entry: AuditEntry,
}

impl AuditEntryBuilder {
    /// Start building a new audit entry.
    pub fn new(action: AuditAction, entity_type: EntityType) -> Self {
        Self {
            entry: AuditEntry::new(action, entity_type),
        }
    }

    /// Set entity ID.
    pub fn entity_id(mut self, id: impl Into<String>) -> Self {
        self.entry.entity_id = Some(id.into());
        self
    }

    /// Set IP address.
    pub fn ip_address(mut self, ip: IpAddr) -> Self {
        self.entry.ip_address = Some(ip);
        self
    }

    /// Add metadata field.
    pub fn metadata(mut self, key: impl Into<String>, value: impl Serialize) -> Self {
        if let Ok(json_value) = serde_json::to_value(value) {
            self.entry.metadata.insert(key.into(), json_value);
        }
        self
    }

    /// Build the audit entry.
    pub fn build(self) -> AuditEntry {
        self.entry
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[test]
    fn test_audit_entry_creation() {
        let entry = AuditEntry::new(AuditAction::ClaimRequested, EntityType::Claim)
            .with_entity_id("claim-123")
            .with_ip_address(IpAddr::V4(Ipv4Addr::new(127, 0, 0, 1)))
            .with_metadata("amount", 1_000_000_000u64);

        assert_eq!(entry.action(), AuditAction::ClaimRequested);
        assert_eq!(entry.entity_id(), Some("claim-123"));
        assert!(entry.ip_address().is_some());
        assert!(entry.metadata().contains_key("amount"));
    }

    #[test]
    fn test_audit_entry_builder() {
        let entry = AuditEntryBuilder::new(AuditAction::ClaimCompleted, EntityType::Claim)
            .entity_id("claim-456")
            .ip_address(IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)))
            .metadata("tx_id", "abc123")
            .metadata("network", "testnet-10")
            .build();

        assert_eq!(entry.action(), AuditAction::ClaimCompleted);
        assert_eq!(entry.entity_id(), Some("claim-456"));
        assert_eq!(entry.metadata().len(), 2);
    }

    #[test]
    fn test_entity_type_string_conversion() {
        assert_eq!(EntityType::Claim.as_str(), "claim");
        assert_eq!(EntityType::parse("claim"), Some(EntityType::Claim));
        assert_eq!(EntityType::parse("unknown"), None);
    }
}

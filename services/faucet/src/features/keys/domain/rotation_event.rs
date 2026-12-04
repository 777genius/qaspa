//! Key rotation events for audit logging

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use super::KeyId;

/// Event emitted during key rotation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RotationEvent {
    /// Type of rotation event
    pub event_type: RotationEventType,
    /// Network the event occurred for
    pub network: String,
    /// Previous key ID (if applicable)
    pub old_key_id: Option<KeyId>,
    /// New key ID
    pub new_key_id: KeyId,
    /// When the event occurred
    pub timestamp: DateTime<Utc>,
    /// Who initiated the operation
    pub initiated_by: String,
    /// Whether the operation succeeded
    pub success: bool,
    /// Error message if failed
    pub error_message: Option<String>,
}

/// Type of rotation event.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RotationEventType {
    /// New secondary key added
    SecondaryKeyAdded,
    /// Primary key rotated
    KeyRotated,
    /// Key marked for deletion
    KeyMarkedForDeletion,
    /// Key securely deleted
    KeyDeleted,
    /// Rotation failed
    RotationFailed,
}

impl RotationEvent {
    /// Create event for secondary key addition.
    pub fn secondary_added(network: &str, key_id: KeyId, initiated_by: &str) -> Self {
        Self {
            event_type: RotationEventType::SecondaryKeyAdded,
            network: network.to_string(),
            old_key_id: None,
            new_key_id: key_id,
            timestamp: Utc::now(),
            initiated_by: initiated_by.to_string(),
            success: true,
            error_message: None,
        }
    }

    /// Create event for successful rotation.
    pub fn rotated(network: &str, old_id: KeyId, new_id: KeyId, initiated_by: &str) -> Self {
        Self {
            event_type: RotationEventType::KeyRotated,
            network: network.to_string(),
            old_key_id: Some(old_id),
            new_key_id: new_id,
            timestamp: Utc::now(),
            initiated_by: initiated_by.to_string(),
            success: true,
            error_message: None,
        }
    }

    /// Create event for failed rotation.
    pub fn failed(network: &str, key_id: KeyId, initiated_by: &str, error: &str) -> Self {
        Self {
            event_type: RotationEventType::RotationFailed,
            network: network.to_string(),
            old_key_id: None,
            new_key_id: key_id,
            timestamp: Utc::now(),
            initiated_by: initiated_by.to_string(),
            success: false,
            error_message: Some(error.to_string()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_secondary_added_event() {
        let key_id = KeyId::new("testnet", 2);
        let event = RotationEvent::secondary_added("testnet", key_id.clone(), "admin");

        assert!(matches!(
            event.event_type,
            RotationEventType::SecondaryKeyAdded
        ));
        assert_eq!(event.network, "testnet");
        assert!(event.old_key_id.is_none());
        assert_eq!(event.new_key_id, key_id);
        assert!(event.success);
    }

    #[test]
    fn test_rotated_event() {
        let old_id = KeyId::new("testnet", 1);
        let new_id = KeyId::new("testnet", 2);
        let event = RotationEvent::rotated("testnet", old_id.clone(), new_id.clone(), "admin");

        assert!(matches!(event.event_type, RotationEventType::KeyRotated));
        assert_eq!(event.old_key_id, Some(old_id));
        assert_eq!(event.new_key_id, new_id);
        assert!(event.success);
    }

    #[test]
    fn test_failed_event() {
        let key_id = KeyId::new("testnet", 1);
        let event = RotationEvent::failed("testnet", key_id, "admin", "No secondary key");

        assert!(matches!(event.event_type, RotationEventType::RotationFailed));
        assert!(!event.success);
        assert_eq!(event.error_message, Some("No secondary key".to_string()));
    }
}

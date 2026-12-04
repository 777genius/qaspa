//! Admin domain events
//!
//! Events emitted after admin operations for audit trail.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use super::admin_action::AdminAction;

/// Domain event: Admin action was recorded
///
/// Emitted after any admin operation for audit trail.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminActionRecorded {
    /// The action that was performed
    pub action: AdminAction,
    /// ID of the admin who performed the action
    pub admin_id: String,
    /// Timestamp of the action
    pub timestamp: DateTime<Utc>,
    /// IP address of the admin (if available)
    pub ip_address: Option<String>,
    /// Whether the action succeeded
    pub success: bool,
    /// Error message if failed
    pub error_message: Option<String>,
}

impl AdminActionRecorded {
    /// Create a successful action event.
    pub fn success(action: AdminAction, admin_id: &str, ip: Option<String>) -> Self {
        Self {
            action,
            admin_id: admin_id.to_string(),
            timestamp: Utc::now(),
            ip_address: ip,
            success: true,
            error_message: None,
        }
    }

    /// Create a failed action event.
    pub fn failure(action: AdminAction, admin_id: &str, ip: Option<String>, error: &str) -> Self {
        Self {
            action,
            admin_id: admin_id.to_string(),
            timestamp: Utc::now(),
            ip_address: ip,
            success: false,
            error_message: Some(error.to_string()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::admin::domain::{CacheType, TargetType};

    #[test]
    fn test_success_event() {
        let action = AdminAction::RateLimitReset {
            target: "127.0.0.1".to_string(),
            target_type: TargetType::Ip,
        };
        let event = AdminActionRecorded::success(action, "admin", Some("192.168.1.1".to_string()));

        assert!(event.success);
        assert!(event.error_message.is_none());
        assert_eq!(event.admin_id, "admin");
    }

    #[test]
    fn test_failure_event() {
        let action = AdminAction::CacheClear {
            cache_type: CacheType::All,
        };
        let event = AdminActionRecorded::failure(action, "admin", None, "Redis connection failed");

        assert!(!event.success);
        assert_eq!(event.error_message, Some("Redis connection failed".to_string()));
    }
}

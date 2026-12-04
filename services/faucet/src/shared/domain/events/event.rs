//! Domain event base types

use std::fmt;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Domain event wrapper containing metadata and payload.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventEnvelope<T> {
    /// Unique event identifier
    pub id: Uuid,
    /// Event metadata
    pub metadata: EventMetadata,
    /// Event payload
    pub payload: T,
}

impl<T> EventEnvelope<T> {
    /// Create new event envelope with auto-generated ID and timestamp.
    pub fn new(event_type: impl Into<String>, payload: T) -> Self {
        Self {
            id: Uuid::new_v4(),
            metadata: EventMetadata {
                event_type: event_type.into(),
                timestamp: Utc::now(),
                correlation_id: None,
                causation_id: None,
            },
            payload,
        }
    }

    /// Add correlation ID for request tracing.
    pub fn with_correlation_id(mut self, correlation_id: Uuid) -> Self {
        self.metadata.correlation_id = Some(correlation_id);
        self
    }

    /// Add causation ID linking to triggering event.
    pub fn with_causation_id(mut self, causation_id: Uuid) -> Self {
        self.metadata.causation_id = Some(causation_id);
        self
    }
}

/// Event metadata for tracing and auditing.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventMetadata {
    /// Event type name (e.g., "claim.requested")
    pub event_type: String,
    /// Event timestamp
    pub timestamp: DateTime<Utc>,
    /// Correlation ID for request tracing
    pub correlation_id: Option<Uuid>,
    /// Causation ID (ID of event that caused this event)
    pub causation_id: Option<Uuid>,
}

/// All domain events in the faucet system.
///
/// Used for Redis Pub/Sub serialization.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "data")]
pub enum DomainEvent {
    /// Claim has been requested
    ClaimRequested(ClaimRequestedEvent),
    /// Claim has been approved for processing
    ClaimApproved(ClaimApprovedEvent),
    /// Transaction has been submitted to the network
    TransactionSubmitted(TransactionSubmittedEvent),
    /// Claim has been completed successfully
    ClaimCompleted(ClaimCompletedEvent),
    /// Claim has failed
    ClaimFailed(ClaimFailedEvent),
}

impl DomainEvent {
    /// Get Redis channel name suffix for this event type.
    ///
    /// The full channel will be `{prefix}:{channel_name}`.
    pub fn channel_name(&self) -> &'static str {
        match self {
            Self::ClaimRequested(_) => "claim.requested",
            Self::ClaimApproved(_) => "claim.approved",
            Self::TransactionSubmitted(_) => "transaction.submitted",
            Self::ClaimCompleted(_) => "claim.completed",
            Self::ClaimFailed(_) => "claim.failed",
        }
    }

    /// Get event type as string.
    pub fn event_type(&self) -> &'static str {
        match self {
            Self::ClaimRequested(_) => "claim.requested",
            Self::ClaimApproved(_) => "claim.approved",
            Self::TransactionSubmitted(_) => "transaction.submitted",
            Self::ClaimCompleted(_) => "claim.completed",
            Self::ClaimFailed(_) => "claim.failed",
        }
    }
}

impl fmt::Display for DomainEvent {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.event_type())
    }
}

/// Event: Claim has been requested.
///
/// Note: Custom Debug impl hides ip_address to prevent PII leakage in logs.
#[derive(Clone, Serialize, Deserialize)]
pub struct ClaimRequestedEvent {
    /// Claim identifier
    pub claim_id: String,
    /// Recipient wallet address
    pub address: String,
    /// Amount in SOMPI
    pub amount: u64,
    /// Network identifier
    pub network: String,
    /// Requester IP address (hidden in Debug output for privacy)
    pub ip_address: String,
    /// Event timestamp
    pub timestamp: DateTime<Utc>,
}

impl fmt::Debug for ClaimRequestedEvent {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ClaimRequestedEvent")
            .field("claim_id", &self.claim_id)
            .field("address", &self.address)
            .field("amount", &self.amount)
            .field("network", &self.network)
            .field("ip_address", &"[REDACTED]")
            .field("timestamp", &self.timestamp)
            .finish()
    }
}

/// Event: Claim has been approved.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimApprovedEvent {
    /// Claim identifier
    pub claim_id: String,
    /// Event timestamp
    pub timestamp: DateTime<Utc>,
}

/// Event: Transaction has been submitted.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionSubmittedEvent {
    /// Claim identifier
    pub claim_id: String,
    /// Transaction identifier
    pub tx_id: String,
    /// Event timestamp
    pub timestamp: DateTime<Utc>,
}

/// Event: Claim completed successfully.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimCompletedEvent {
    /// Claim identifier
    pub claim_id: String,
    /// Transaction identifier
    pub tx_id: String,
    /// Amount sent in SOMPI
    pub amount: u64,
    /// Event timestamp
    pub timestamp: DateTime<Utc>,
}

/// Event: Claim has failed.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimFailedEvent {
    /// Claim identifier
    pub claim_id: String,
    /// Failure reason
    pub reason: String,
    /// Error code (optional)
    pub error_code: Option<String>,
    /// Event timestamp
    pub timestamp: DateTime<Utc>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_event_envelope_creation() {
        let event = ClaimRequestedEvent {
            claim_id: "test-123".to_string(),
            address: "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
                .to_string(),
            amount: 1_000_000_000,
            network: "testnet-10".to_string(),
            ip_address: "127.0.0.1".to_string(),
            timestamp: Utc::now(),
        };

        let envelope = EventEnvelope::new("claim.requested", event);
        assert_eq!(envelope.metadata.event_type, "claim.requested");
        assert!(envelope.metadata.correlation_id.is_none());
    }

    #[test]
    fn test_event_envelope_with_correlation() {
        let event = ClaimApprovedEvent {
            claim_id: "test-123".to_string(),
            timestamp: Utc::now(),
        };

        let correlation_id = Uuid::new_v4();
        let envelope = EventEnvelope::new("claim.approved", event).with_correlation_id(correlation_id);

        assert_eq!(envelope.metadata.correlation_id, Some(correlation_id));
    }

    #[test]
    fn test_domain_event_channel_names() {
        let event = DomainEvent::ClaimRequested(ClaimRequestedEvent {
            claim_id: "test".to_string(),
            address: "kaspa:test".to_string(),
            amount: 100,
            network: "mainnet".to_string(),
            ip_address: "127.0.0.1".to_string(),
            timestamp: Utc::now(),
        });

        assert_eq!(event.channel_name(), "claim.requested");
        assert_eq!(event.event_type(), "claim.requested");
    }

    #[test]
    fn test_domain_event_serialization() {
        let event = DomainEvent::ClaimCompleted(ClaimCompletedEvent {
            claim_id: "claim-123".to_string(),
            tx_id: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef".to_string(),
            amount: 1_000_000_000,
            timestamp: Utc::now(),
        });

        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"type\":\"ClaimCompleted\""));

        let deserialized: DomainEvent = serde_json::from_str(&json).unwrap();
        assert_eq!(deserialized.event_type(), "claim.completed");
    }
}

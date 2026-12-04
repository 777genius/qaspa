//! Claim-specific domain events
//!
//! These events are raised by the Claim aggregate and published
//! for other parts of the system to react to.

use chrono::Utc;

use crate::shared::domain::events::{
    ClaimApprovedEvent, ClaimCompletedEvent, ClaimFailedEvent, ClaimRequestedEvent,
    DomainEvent, TransactionSubmittedEvent,
};

use super::claim::Claim;

/// Factory for creating claim-related domain events.
pub struct ClaimEvents;

impl ClaimEvents {
    /// Create a ClaimRequested event from a Claim.
    pub fn requested(claim: &Claim) -> DomainEvent {
        DomainEvent::ClaimRequested(ClaimRequestedEvent {
            claim_id: claim.id().to_string(),
            address: claim.wallet_address().to_string(),
            amount: claim.amount().as_sompi(),
            network: claim.network().to_string(),
            ip_address: claim.ip_address().to_string(),
            timestamp: Utc::now(),
        })
    }

    /// Create a ClaimApproved event.
    pub fn approved(claim: &Claim) -> DomainEvent {
        DomainEvent::ClaimApproved(ClaimApprovedEvent {
            claim_id: claim.id().to_string(),
            timestamp: Utc::now(),
        })
    }

    /// Create a TransactionSubmitted event.
    pub fn transaction_submitted(claim: &Claim) -> DomainEvent {
        let tx_id = claim
            .transaction_id()
            .map(|t| t.to_string())
            .unwrap_or_default();

        DomainEvent::TransactionSubmitted(TransactionSubmittedEvent {
            claim_id: claim.id().to_string(),
            tx_id,
            timestamp: Utc::now(),
        })
    }

    /// Create a ClaimCompleted event.
    pub fn completed(claim: &Claim) -> DomainEvent {
        let tx_id = claim
            .transaction_id()
            .map(|t| t.to_string())
            .unwrap_or_default();

        DomainEvent::ClaimCompleted(ClaimCompletedEvent {
            claim_id: claim.id().to_string(),
            tx_id,
            amount: claim.amount().as_sompi(),
            timestamp: Utc::now(),
        })
    }

    /// Create a ClaimFailed event.
    pub fn failed(claim: &Claim, reason: impl Into<String>) -> DomainEvent {
        DomainEvent::ClaimFailed(ClaimFailedEvent {
            claim_id: claim.id().to_string(),
            reason: reason.into(),
            error_code: None,
            timestamp: Utc::now(),
        })
    }

    /// Create a ClaimFailed event with error code.
    pub fn failed_with_code(
        claim: &Claim,
        reason: impl Into<String>,
        error_code: impl Into<String>,
    ) -> DomainEvent {
        DomainEvent::ClaimFailed(ClaimFailedEvent {
            claim_id: claim.id().to_string(),
            reason: reason.into(),
            error_code: Some(error_code.into()),
            timestamp: Utc::now(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shared::domain::value_objects::{Amount, NetworkId, WalletAddress};
    use std::net::{IpAddr, Ipv4Addr};

    fn test_claim() -> Claim {
        Claim::new(
            WalletAddress::new_unchecked(
                "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            ),
            Amount::from_kaspa(10),
            NetworkId::Testnet(10),
            IpAddr::V4(Ipv4Addr::new(127, 0, 0, 1)),
            None,
        )
    }

    #[test]
    fn test_requested_event() {
        let claim = test_claim();
        let event = ClaimEvents::requested(&claim);

        match event {
            DomainEvent::ClaimRequested(e) => {
                assert_eq!(e.claim_id, claim.id().to_string());
                assert_eq!(e.amount, claim.amount().as_sompi());
                assert_eq!(e.network, "testnet-10");
            }
            _ => panic!("Wrong event type"),
        }
    }

    #[test]
    fn test_failed_event() {
        let claim = test_claim();
        let event = ClaimEvents::failed(&claim, "Test failure");

        match event {
            DomainEvent::ClaimFailed(e) => {
                assert_eq!(e.reason, "Test failure");
                assert!(e.error_code.is_none());
            }
            _ => panic!("Wrong event type"),
        }
    }

    #[test]
    fn test_failed_with_code_event() {
        let claim = test_claim();
        let event = ClaimEvents::failed_with_code(&claim, "Rate limit", "RATE_LIMIT_EXCEEDED");

        match event {
            DomainEvent::ClaimFailed(e) => {
                assert_eq!(e.reason, "Rate limit");
                assert_eq!(e.error_code, Some("RATE_LIMIT_EXCEEDED".to_string()));
            }
            _ => panic!("Wrong event type"),
        }
    }
}

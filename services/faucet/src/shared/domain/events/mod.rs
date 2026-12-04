//! Domain events base traits and types
//!
//! Provides the foundation for domain event-driven architecture.
//! Events are published via Redis Pub/Sub for distributed processing.

mod event;

pub use event::{
    ClaimApprovedEvent, ClaimCompletedEvent, ClaimFailedEvent, ClaimRequestedEvent,
    DomainEvent, EventEnvelope, EventMetadata, TransactionSubmittedEvent,
};

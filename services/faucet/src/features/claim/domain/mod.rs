//! Claim domain layer
//!
//! Contains the Claim aggregate root, value objects, repository trait,
//! domain events, and domain errors.

mod claim;
mod claim_id;
mod claim_status;
mod errors;
mod events;
mod repository;

pub use claim::Claim;
pub use claim_id::ClaimId;
pub use claim_status::ClaimStatus;
pub use errors::ClaimError;
pub use events::ClaimEvents;
pub use repository::{ClaimRepository, ClaimRepositoryError};

//! Claim presentation layer
//!
//! HTTP handlers, DTOs, and routes for claim feature.

mod dto;
mod handlers;
mod routes;

pub use dto::{ClaimHistoryItem, ClaimRequest, ClaimResponseDto};
pub use handlers::{claim_funds, get_claim_history};
pub use routes::claim_routes;

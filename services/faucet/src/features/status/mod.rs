//! Status Feature
//!
//! Provides faucet status information and health checks.

pub mod application;
pub mod presentation;

// Re-exports
pub use application::queries::{
    FaucetStatusResponse, GetFaucetStatusHandler, GetFaucetStatusHandlerPort, GetFaucetStatusQuery,
    StatusQueryError,
};

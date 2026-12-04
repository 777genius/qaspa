//! Status Queries (CQRS)
//!
//! Contains query handlers for faucet status.

mod faucet_status;

pub use faucet_status::{
    FaucetStatusResponse, GetFaucetStatusHandler, GetFaucetStatusHandlerPort, GetFaucetStatusQuery,
    StatusQueryError,
};

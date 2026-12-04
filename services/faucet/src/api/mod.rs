//! API composition layer
//!
//! This module is responsible for:
//! - Building the main router
//! - Combining feature routes
//! - Setting up middleware
//! - Managing application state

pub mod router;
pub mod state;

pub use router::{build_dev_router, build_router, GlobalRateLimitConfig};
pub use state::AppState;

//! Shared HTTP infrastructure
//!
//! Common HTTP types, extractors, and error handling for all features.

mod error;
mod extractors;

pub use error::{ApiError, ApiResponse};
pub use extractors::{ClientIp, TrustedProxies};

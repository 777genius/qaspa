//! Abuse Protection Feature
//!
//! Provides advanced protection against faucet abuse:
//! - Daily/Weekly claim caps
//! - Progressive cooldown
//! - VPN/Proxy/Tor detection
//! - IP reputation scoring

pub mod application;
pub mod domain;
pub mod infrastructure;

pub use application::ports::*;
pub use application::services::*;
pub use domain::*;
pub use infrastructure::*;

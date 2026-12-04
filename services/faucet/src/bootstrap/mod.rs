//! Application bootstrap - initialization and configuration
//!
//! This module handles:
//! - Configuration loading
//! - Dependency injection setup
//! - Server initialization
//! - Tracing/logging setup

pub mod config;
pub mod di;
pub mod events;
pub mod server;
mod tracing;

pub use self::tracing::init_tracing;

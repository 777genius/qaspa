//! Qaspa Faucet API
//!
//! Feature-based architecture with DDD + Clean Architecture inside each feature.
//!
//! # Architecture
//!
//! - **bootstrap/** - Application initialization and configuration
//! - **shared/** - Shared kernel (domain primitives, common ports)
//! - **features/** - Feature modules (vertical slices)
//! - **api/** - API composition and routing

// TODO: Remove these allows as the codebase matures and exports are used
#![allow(dead_code)]
#![allow(unused_imports)]
#![allow(clippy::enum_variant_names)]

pub mod api;
pub mod bootstrap;
pub mod features;
pub mod shared;

#[cfg(test)]
mod tests;

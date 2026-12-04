//! Shared Kernel - common code across features
//!
//! This module contains:
//! - **domain/** - Shared domain primitives (value objects, events, errors)
//! - **application/** - Shared application layer (CQRS base, common ports)
//! - **infrastructure/** - Shared infrastructure (DB, Redis, HTTP utilities)

pub mod application;
pub mod domain;
pub mod infrastructure;

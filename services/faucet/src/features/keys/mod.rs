//! Key management feature
//!
//! Provides secure key rotation for Kaspa private keys with zero-downtime.
//!
//! ## Architecture
//!
//! Follows DDD/Clean Architecture:
//! - `domain/` - Entities, value objects, domain events
//! - `application/` - Ports (traits), use cases (commands/queries)
//! - `infrastructure/` - Adapters (implementations)
//! - `presentation/` - HTTP handlers, DTOs, routes

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

// Re-exports for convenience
pub use application::{KeyManager, KeyStatusInfo, RotateKeyCommand, RotateKeyCommandHandler};
pub use domain::{DualKeyPair, KeyError, KeyId, KeyStatus, ManagedKey, RotationEvent};
pub use infrastructure::KeyManagerImpl;
pub use presentation::{keys_routes, KeysState};

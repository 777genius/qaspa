//! Common ports (CachePort, EventPublisher)
//!
//! Shared interfaces for caching and event publishing.

mod cache;
mod events;

pub use cache::{CacheError, CachePort};
pub use events::{EventPublishError, EventPublisher, EventStream, EventSubscriber};

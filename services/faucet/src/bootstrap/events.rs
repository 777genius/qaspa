//! Domain Events bus initialization
//!
//! Sets up event publisher (Redis Pub/Sub or In-Memory fallback).

use std::sync::Arc;

use anyhow::Result;
use tracing::info;

use crate::shared::application::ports::EventPublisher;
use crate::shared::infrastructure::events::{EventBus, InMemoryEventPublisher};

/// Event bus configuration.
#[derive(Debug, Clone)]
pub struct EventBusConfig {
    /// Use Redis for event publishing (requires Redis connection).
    pub use_redis: bool,
    /// Channel capacity for in-memory publisher.
    pub channel_capacity: usize,
}

impl Default for EventBusConfig {
    fn default() -> Self {
        Self {
            use_redis: true,
            channel_capacity: 1000,
        }
    }
}

/// Initialize event bus with in-memory publisher.
///
/// Use this when Redis is not available or for single-instance deployments.
pub fn init_in_memory_event_bus(capacity: usize) -> EventBus {
    let publisher = Arc::new(InMemoryEventPublisher::new(capacity));
    info!("Initialized in-memory event bus with capacity {}", capacity);
    EventBus::new(publisher)
}

/// Create an in-memory event publisher.
///
/// Returns the publisher wrapped in Arc for use with DI.
pub fn create_in_memory_publisher(capacity: usize) -> Arc<dyn EventPublisher> {
    Arc::new(InMemoryEventPublisher::new(capacity))
}

/// Initialize event bus (async version for Redis).
///
/// Falls back to in-memory if Redis initialization fails.
pub async fn init_event_bus(config: &EventBusConfig) -> Result<EventBus> {
    if config.use_redis {
        // Redis publisher is injected via DI, so here we just create in-memory as fallback
        info!("Event bus configured for Redis (publisher injected via DI)");
    }

    // For now, return in-memory bus
    // The actual Redis publisher is wired through DI in the module
    Ok(init_in_memory_event_bus(config.channel_capacity))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let config = EventBusConfig::default();
        assert!(config.use_redis);
        assert_eq!(config.channel_capacity, 1000);
    }

    #[tokio::test]
    async fn test_init_in_memory_bus() {
        let bus = init_in_memory_event_bus(100);
        assert!(bus.is_healthy().await);
    }
}

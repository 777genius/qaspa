//! In-Memory Event Bus
//!
//! Provides a simple in-memory event publisher using tokio broadcast channels.
//! Used as fallback when Redis is unavailable or for single-instance deployments.

use std::sync::Arc;

use async_trait::async_trait;
use tokio::sync::broadcast;
use tracing::{debug, info, warn};

use crate::shared::application::ports::{EventPublishError, EventPublisher};
use crate::shared::domain::events::DomainEvent;

/// Default channel capacity for in-memory event bus.
const DEFAULT_CHANNEL_CAPACITY: usize = 1000;

/// In-memory event publisher using tokio broadcast channels.
///
/// This is suitable for:
/// - Single-instance deployments
/// - Development/testing environments
/// - Fallback when Redis is unavailable
pub struct InMemoryEventPublisher {
    sender: broadcast::Sender<DomainEvent>,
}

impl Default for InMemoryEventPublisher {
    fn default() -> Self {
        Self::new(DEFAULT_CHANNEL_CAPACITY)
    }
}

impl<M: shaku::Module> shaku::Component<M> for InMemoryEventPublisher {
    type Interface = dyn EventPublisher;
    type Parameters = ();

    fn build(_: &mut shaku::ModuleBuildContext<M>, _: Self::Parameters) -> Box<Self::Interface> {
        Box::new(InMemoryEventPublisher::default())
    }
}

impl InMemoryEventPublisher {
    /// Create a new in-memory event publisher with specified capacity.
    pub fn new(capacity: usize) -> Self {
        let (sender, _) = broadcast::channel(capacity);
        info!("InMemoryEventPublisher created with capacity {}", capacity);
        Self { sender }
    }

    /// Get a receiver for subscribing to events.
    ///
    /// Each receiver gets a copy of all events published after subscription.
    pub fn subscribe(&self) -> broadcast::Receiver<DomainEvent> {
        self.sender.subscribe()
    }

    /// Get the number of active receivers.
    pub fn receiver_count(&self) -> usize {
        self.sender.receiver_count()
    }
}

#[async_trait]
impl EventPublisher for InMemoryEventPublisher {
    async fn publish(&self, event: DomainEvent) -> Result<(), EventPublishError> {
        let channel = event.channel_name();

        match self.sender.send(event) {
            Ok(receivers) => {
                debug!(
                    "Published event to channel {}, {} receivers",
                    channel, receivers
                );
                Ok(())
            }
            Err(_) => {
                // No receivers - this is not an error, just log it
                debug!("Published event to channel {} but no receivers", channel);
                Ok(())
            }
        }
    }

    async fn publish_many(&self, events: Vec<DomainEvent>) -> Result<(), EventPublishError> {
        for event in events {
            self.publish(event).await?;
        }
        Ok(())
    }

    async fn is_healthy(&self) -> bool {
        // In-memory publisher is always healthy
        true
    }
}

/// Noop event publisher for testing or when events should be discarded.
///
/// All events are logged and discarded. Useful for:
/// - Unit tests that don't care about events
/// - Temporary disabling of event publishing
#[derive(Default)]
pub struct NoopEventPublisher;

impl<M: shaku::Module> shaku::Component<M> for NoopEventPublisher {
    type Interface = dyn EventPublisher;
    type Parameters = ();

    fn build(_: &mut shaku::ModuleBuildContext<M>, _: Self::Parameters) -> Box<Self::Interface> {
        Box::new(NoopEventPublisher)
    }
}

#[async_trait]
impl EventPublisher for NoopEventPublisher {
    async fn publish(&self, event: DomainEvent) -> Result<(), EventPublishError> {
        debug!("NoopEventPublisher: Discarding event on channel {}", event.channel_name());
        Ok(())
    }

    async fn publish_many(&self, events: Vec<DomainEvent>) -> Result<(), EventPublishError> {
        debug!("NoopEventPublisher: Discarding {} events", events.len());
        Ok(())
    }

    async fn is_healthy(&self) -> bool {
        true
    }
}

/// Event handler trait for processing domain events.
///
/// Implement this trait to create event handlers that react to domain events.
#[async_trait]
pub trait EventHandler: Send + Sync {
    /// Handle a domain event.
    async fn handle(&self, event: &DomainEvent) -> Result<(), EventHandlerError>;

    /// Get the channels this handler is interested in.
    fn channels(&self) -> Vec<&'static str>;
}

/// Event handler errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum EventHandlerError {
    #[error("Handler failed: {0}")]
    Failed(String),

    #[error("Handler skipped: {0}")]
    Skipped(String),
}

/// Event bus for managing event subscriptions and dispatching.
///
/// Coordinates between publishers and handlers.
pub struct EventBus {
    publisher: Arc<dyn EventPublisher>,
    handlers: Vec<Arc<dyn EventHandler>>,
}

impl EventBus {
    /// Create a new event bus with the given publisher.
    pub fn new(publisher: Arc<dyn EventPublisher>) -> Self {
        Self {
            publisher,
            handlers: Vec::new(),
        }
    }

    /// Register an event handler.
    pub fn register_handler(&mut self, handler: Arc<dyn EventHandler>) {
        info!(
            "Registered event handler for channels: {:?}",
            handler.channels()
        );
        self.handlers.push(handler);
    }

    /// Dispatch an event to all registered handlers.
    pub async fn dispatch(&self, event: DomainEvent) -> Result<(), EventPublishError> {
        let channel = event.channel_name();

        // First, publish the event
        self.publisher.publish(event.clone()).await?;

        // Then dispatch to local handlers
        for handler in &self.handlers {
            if handler.channels().contains(&channel) {
                if let Err(e) = handler.handle(&event).await {
                    warn!("Event handler failed for channel {}: {}", channel, e);
                }
            }
        }

        Ok(())
    }

    /// Check if the event bus is healthy.
    pub async fn is_healthy(&self) -> bool {
        self.publisher.is_healthy().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shared::domain::events::ClaimRequestedEvent;
    use chrono::Utc;

    fn test_event() -> DomainEvent {
        DomainEvent::ClaimRequested(ClaimRequestedEvent {
            claim_id: "test-id".to_string(),
            address: "kaspa:test".to_string(),
            amount: 1000,
            network: "testnet".to_string(),
            ip_address: "127.0.0.1".to_string(),
            timestamp: Utc::now(),
        })
    }

    #[tokio::test]
    async fn test_in_memory_publish() {
        let publisher = InMemoryEventPublisher::new(10);
        let mut receiver = publisher.subscribe();

        let event = test_event();
        publisher.publish(event.clone()).await.unwrap();

        let received = receiver.recv().await.unwrap();
        assert_eq!(received.channel_name(), event.channel_name());
    }

    #[tokio::test]
    async fn test_in_memory_multiple_receivers() {
        let publisher = InMemoryEventPublisher::new(10);
        let mut rx1 = publisher.subscribe();
        let mut rx2 = publisher.subscribe();

        assert_eq!(publisher.receiver_count(), 2);

        publisher.publish(test_event()).await.unwrap();

        assert!(rx1.recv().await.is_ok());
        assert!(rx2.recv().await.is_ok());
    }

    #[tokio::test]
    async fn test_noop_publisher() {
        let publisher = NoopEventPublisher;

        // Should not error
        publisher.publish(test_event()).await.unwrap();
        publisher.publish_many(vec![test_event(), test_event()]).await.unwrap();

        assert!(publisher.is_healthy().await);
    }

    #[tokio::test]
    async fn test_event_bus_dispatch() {
        let publisher = Arc::new(InMemoryEventPublisher::new(10));
        let bus = EventBus::new(publisher);

        let event = test_event();
        bus.dispatch(event).await.unwrap();

        assert!(bus.is_healthy().await);
    }
}

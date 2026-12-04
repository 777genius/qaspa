//! Event Publisher Port (Interface)
//!
//! Defines the interface for publishing domain events.
//! Implementations are in the infrastructure layer (e.g., Redis Pub/Sub).

use async_trait::async_trait;
use shaku::Interface;

use crate::shared::domain::events::DomainEvent;

/// Event publisher port - interface for publishing domain events.
///
/// This is a domain port - implementations are in infrastructure layer.
/// Events are published to channels for async processing by subscribers.
#[async_trait]
pub trait EventPublisher: Interface + Send + Sync {
    /// Publish a single domain event.
    async fn publish(&self, event: DomainEvent) -> Result<(), EventPublishError>;

    /// Publish multiple domain events.
    async fn publish_many(&self, events: Vec<DomainEvent>) -> Result<(), EventPublishError>;

    /// Check if publisher is healthy.
    async fn is_healthy(&self) -> bool;
}

/// Event subscriber port - interface for subscribing to domain events.
///
/// Subscribers receive events from channels for processing.
#[async_trait]
pub trait EventSubscriber: Send + Sync {
    /// Subscribe to events on a channel.
    async fn subscribe(&self, channel: &str) -> Result<EventStream, EventPublishError>;

    /// Unsubscribe from a channel.
    async fn unsubscribe(&self, channel: &str) -> Result<(), EventPublishError>;
}

/// Stream of domain events from a subscription.
pub type EventStream = tokio::sync::mpsc::Receiver<DomainEvent>;

/// Event publishing/subscription errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum EventPublishError {
    /// Connection to event bus failed
    #[error("Connection failed: {0}")]
    ConnectionFailed(String),

    /// Publishing failed
    #[error("Publish failed: {0}")]
    PublishFailed(String),

    /// Subscription failed
    #[error("Subscription failed: {0}")]
    SubscriptionFailed(String),

    /// Serialization error
    #[error("Serialization error: {0}")]
    SerializationError(String),

    /// Channel not found
    #[error("Channel not found: {0}")]
    ChannelNotFound(String),
}

impl EventPublishError {
    pub fn connection_failed(msg: impl Into<String>) -> Self {
        Self::ConnectionFailed(msg.into())
    }

    pub fn publish_failed(msg: impl Into<String>) -> Self {
        Self::PublishFailed(msg.into())
    }

    pub fn subscription_failed(msg: impl Into<String>) -> Self {
        Self::SubscriptionFailed(msg.into())
    }

    pub fn serialization_error(msg: impl Into<String>) -> Self {
        Self::SerializationError(msg.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_messages() {
        let err = EventPublishError::publish_failed("queue full");
        assert!(err.to_string().contains("queue full"));

        let err = EventPublishError::connection_failed("timeout");
        assert!(err.to_string().contains("Connection"));
    }
}

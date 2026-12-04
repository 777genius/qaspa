//! Redis Pub/Sub Implementation
//!
//! Implements EventPublisher using Redis Pub/Sub.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use deadpool_redis::redis::{self, AsyncCommands};
use shaku::Component;
use tokio::time::timeout;
use tracing::{debug, error, warn};

use crate::shared::application::ports::{EventPublishError, EventPublisher};
use crate::shared::domain::events::DomainEvent;

use super::pool::RedisPool;

/// Redis channel prefix for faucet events.
const CHANNEL_PREFIX: &str = "faucet:events";

/// Default timeout for Redis operations.
const REDIS_OPERATION_TIMEOUT: Duration = Duration::from_secs(5);

/// Redis event publisher implementation.
#[derive(Component)]
#[shaku(interface = EventPublisher)]
pub struct RedisEventPublisher {
    #[shaku(inject)]
    pool: Arc<dyn RedisPool>,
}

#[async_trait]
impl EventPublisher for RedisEventPublisher {
    async fn publish(&self, event: DomainEvent) -> Result<(), EventPublishError> {
        let channel = format!("{}:{}", CHANNEL_PREFIX, event.channel_name());

        // Serialize event to JSON
        let payload = serde_json::to_string(&event)
            .map_err(|e| EventPublishError::serialization_error(e.to_string()))?;

        // Get connection with timeout to prevent pool exhaustion
        let mut conn = timeout(REDIS_OPERATION_TIMEOUT, self.pool.pool().get())
            .await
            .map_err(|_| EventPublishError::connection_failed("Connection timeout"))?
            .map_err(|e| EventPublishError::connection_failed(e.to_string()))?;

        // Publish with timeout
        let subscribers: i64 = timeout(REDIS_OPERATION_TIMEOUT, conn.publish(&channel, &payload))
            .await
            .map_err(|_| EventPublishError::publish_failed("Publish timeout"))?
            .map_err(|e| EventPublishError::publish_failed(e.to_string()))?;

        debug!(
            "Published event to {}, {} subscribers received",
            channel, subscribers
        );

        Ok(())
    }

    async fn publish_many(&self, events: Vec<DomainEvent>) -> Result<(), EventPublishError> {
        for event in events {
            self.publish(event).await?;
        }
        Ok(())
    }

    async fn is_healthy(&self) -> bool {
        // Use shorter timeout for health checks
        let health_timeout = Duration::from_secs(2);

        let conn_result = timeout(health_timeout, self.pool.pool().get()).await;
        match conn_result {
            Ok(Ok(mut conn)) => {
                let ping_result = timeout(
                    health_timeout,
                    redis::cmd("PING").query_async::<String>(&mut conn),
                )
                .await;

                match ping_result {
                    Ok(Ok(response)) => response == "PONG",
                    Ok(Err(e)) => {
                        warn!("Redis pub/sub health check failed: {}", e);
                        false
                    }
                    Err(_) => {
                        warn!("Redis pub/sub health check timed out");
                        false
                    }
                }
            }
            Ok(Err(e)) => {
                error!("Failed to get Redis connection for pub/sub: {}", e);
                false
            }
            Err(_) => {
                error!("Redis pub/sub connection timeout");
                false
            }
        }
    }
}

// Note: Redis event subscriber was removed as it was a non-functional placeholder.
// For event subscription, use InMemoryEventPublisher from shared::infrastructure::events
// which provides working in-process event subscription via tokio::sync::broadcast.
//
// If Redis-based distributed event subscription is needed in the future,
// implement using redis::aio::PubSub with proper connection lifecycle management.

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn test_channel_prefix() {
        assert_eq!(CHANNEL_PREFIX, "faucet:events");
    }

    #[test]
    fn test_channel_name_format() {
        let event = DomainEvent::ClaimRequested(crate::shared::domain::events::ClaimRequestedEvent {
            claim_id: "test".to_string(),
            address: "kaspa:test".to_string(),
            amount: 1000,
            network: "testnet".to_string(),
            ip_address: "127.0.0.1".to_string(),
            timestamp: Utc::now(),
        });

        let channel = format!("{}:{}", CHANNEL_PREFIX, event.channel_name());
        assert_eq!(channel, "faucet:events:claim.requested");
    }
}

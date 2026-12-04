//! Rotate key command (CQRS pattern)

use std::sync::Arc;

use crate::features::keys::application::ports::KeyManager;
use crate::features::keys::domain::{KeyError, RotationEvent};

/// Command to rotate a key for a network.
pub struct RotateKeyCommand {
    /// Network to rotate key for
    pub network: String,
    /// Who initiated the rotation
    pub initiated_by: String,
}

/// Handler for key rotation commands.
pub struct RotateKeyCommandHandler {
    key_manager: Arc<dyn KeyManager>,
}

impl RotateKeyCommandHandler {
    /// Create a new handler with the given key manager.
    pub fn new(key_manager: Arc<dyn KeyManager>) -> Self {
        Self { key_manager }
    }

    /// Handle a key rotation command.
    pub async fn handle(&self, command: RotateKeyCommand) -> Result<RotationEvent, KeyError> {
        // Validate rotation is ready
        if !self.key_manager.is_rotation_ready(&command.network).await? {
            return Err(KeyError::RotationNotReady(command.network));
        }

        // Perform rotation
        self.key_manager
            .rotate_key(&command.network, &command.initiated_by)
            .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::keys::domain::KeyId;
    use async_trait::async_trait;
    use secrecy::SecretString;
    use std::collections::HashMap;

    struct MockKeyManager {
        rotation_ready: bool,
    }

    #[async_trait]
    impl KeyManager for MockKeyManager {
        async fn get_signing_key(
            &self,
            _network: &str,
        ) -> Result<Arc<crate::features::keys::domain::ManagedKey>, KeyError> {
            unimplemented!()
        }

        async fn get_verification_keys(
            &self,
            _network: &str,
        ) -> Result<Vec<Arc<crate::features::keys::domain::ManagedKey>>, KeyError> {
            unimplemented!()
        }

        async fn add_secondary_key(
            &self,
            _network: &str,
            _key: SecretString,
            _initiated_by: &str,
        ) -> Result<KeyId, KeyError> {
            unimplemented!()
        }

        async fn rotate_key(
            &self,
            network: &str,
            initiated_by: &str,
        ) -> Result<RotationEvent, KeyError> {
            Ok(RotationEvent::rotated(
                network,
                KeyId::new(network, 1),
                KeyId::new(network, 2),
                initiated_by,
            ))
        }

        async fn is_rotation_ready(&self, _network: &str) -> Result<bool, KeyError> {
            Ok(self.rotation_ready)
        }

        async fn get_status(
            &self,
        ) -> Result<HashMap<String, crate::features::keys::application::ports::KeyStatusInfo>, KeyError> {
            Ok(HashMap::new())
        }

        async fn get_rotation_history(&self, _network: &str, _limit: usize) -> Result<Vec<RotationEvent>, KeyError> {
            Ok(vec![])
        }
    }

    #[tokio::test]
    async fn test_rotate_key_success() {
        let manager = Arc::new(MockKeyManager {
            rotation_ready: true,
        });
        let handler = RotateKeyCommandHandler::new(manager);

        let command = RotateKeyCommand {
            network: "testnet".to_string(),
            initiated_by: "admin".to_string(),
        };

        let result = handler.handle(command).await;
        assert!(result.is_ok());
    }

    #[tokio::test]
    async fn test_rotate_key_not_ready() {
        let manager = Arc::new(MockKeyManager {
            rotation_ready: false,
        });
        let handler = RotateKeyCommandHandler::new(manager);

        let command = RotateKeyCommand {
            network: "testnet".to_string(),
            initiated_by: "admin".to_string(),
        };

        let result = handler.handle(command).await;
        assert!(matches!(result, Err(KeyError::RotationNotReady(_))));
    }
}

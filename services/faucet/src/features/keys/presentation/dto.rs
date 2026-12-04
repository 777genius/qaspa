//! Key management DTOs

use secrecy::SecretString;
use serde::{Deserialize, Deserializer, Serialize};
use std::fmt;
use zeroize::Zeroize;

/// Response for key status endpoint.
#[derive(Debug, Serialize)]
pub struct KeyStatusResponse {
    pub networks: Vec<NetworkKeyStatus>,
}

/// Key status for a single network.
#[derive(Debug, Serialize)]
pub struct NetworkKeyStatus {
    pub network: String,
    pub primary_key_id: String,
    pub primary_address: String,
    pub secondary_key_id: Option<String>,
    pub secondary_address: Option<String>,
    pub rotation_ready: bool,
    pub last_rotation: Option<String>,
}

/// Request to add a secondary key.
///
/// SECURITY: Uses SecretString with zeroizing deserializer to prevent key leakage.
/// Custom Debug impl prevents accidental logging of the key.
#[derive(Deserialize)]
pub struct AddSecondaryKeyRequest {
    #[serde(deserialize_with = "deserialize_secret_string")]
    pub private_key: SecretString,
}

impl fmt::Debug for AddSecondaryKeyRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AddSecondaryKeyRequest")
            .field("private_key", &"[REDACTED]")
            .finish()
    }
}

/// Deserializes a string into SecretString, zeroizing the intermediate String.
///
/// SECURITY: This ensures the plaintext key is cleared from memory immediately
/// after being wrapped in SecretString.
fn deserialize_secret_string<'de, D>(deserializer: D) -> Result<SecretString, D::Error>
where
    D: Deserializer<'de>,
{
    let mut s = String::deserialize(deserializer)?;
    let secret = SecretString::from(s.clone());
    s.zeroize();
    Ok(secret)
}

/// Response for adding a secondary key.
#[derive(Debug, Serialize)]
pub struct AddKeyResponse {
    pub key_id: String,
    pub network: String,
    pub message: String,
}

/// Response for key rotation.
#[derive(Debug, Serialize)]
pub struct RotationResponse {
    pub old_key_id: Option<String>,
    pub new_key_id: String,
    pub network: String,
    pub timestamp: String,
}

/// Rotation history item.
#[derive(Debug, Serialize)]
pub struct RotationHistoryItem {
    pub event_type: String,
    pub old_key_id: Option<String>,
    pub new_key_id: String,
    pub timestamp: String,
    pub initiated_by: String,
    pub success: bool,
    pub error: Option<String>,
}

//! Key status enum

use serde::{Deserialize, Serialize};

/// Status of a managed key.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KeyStatus {
    /// Key is active and can be used for signing
    Active,
    /// Key is inactive but retained for verification
    Inactive,
    /// Key is scheduled for secure deletion
    PendingDeletion,
}

impl Default for KeyStatus {
    fn default() -> Self {
        Self::Active
    }
}

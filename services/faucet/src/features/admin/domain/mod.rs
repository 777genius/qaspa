//! Admin domain layer
//!
//! Contains value objects and domain events for admin operations.

mod admin_action;
mod events;
mod whitelist_entry;

pub use admin_action::{AdminAction, CacheType, TargetType};
pub use events::AdminActionRecorded;
pub use whitelist_entry::{WhitelistEntry, WhitelistEntryType};

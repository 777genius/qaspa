//! Audit domain layer
//!
//! Contains audit log entities, actions, and repository trait.

mod audit_action;
mod audit_entry;
mod repository;

pub use audit_action::AuditAction;
pub use audit_entry::{AuditEntry, AuditEntryBuilder, AuditEntryId, EntityType};
pub use repository::{AuditRepository, AuditRepositoryError};

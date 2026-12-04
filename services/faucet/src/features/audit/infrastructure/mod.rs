//! Audit infrastructure layer (SeaORM)

pub mod entity;
mod repository;

pub use entity::Entity as AuditEntity;
pub use entity::Model as AuditModel;
pub use repository::SeaOrmAuditRepository;

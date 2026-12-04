//! Database migrations

pub use sea_orm_migration::prelude::*;

mod m20240101_000001_create_claims_table;
mod m20240101_000002_create_audit_log_table;
mod m20240101_000003_add_idempotency_key;
mod m20240101_000004_create_pending_transactions;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20240101_000001_create_claims_table::Migration),
            Box::new(m20240101_000002_create_audit_log_table::Migration),
            Box::new(m20240101_000003_add_idempotency_key::Migration),
            Box::new(m20240101_000004_create_pending_transactions::Migration),
        ]
    }
}

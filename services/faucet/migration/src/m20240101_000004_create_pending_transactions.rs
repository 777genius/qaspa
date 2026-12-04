//! Create pending_transactions table migration
//!
//! This table implements WAL (Write-Ahead Log) pattern to prevent double-spend
//! when DB persistence fails after a transaction has been submitted.

use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(PendingTransactions::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(PendingTransactions::Id)
                            .uuid()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::ClaimId)
                            .uuid()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::TxId)
                            .string_len(64)
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::Status)
                            .string_len(20)
                            .not_null()
                            .default("pending"),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::ConfirmedAt)
                            .timestamp_with_time_zone()
                            .null(),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .from(PendingTransactions::Table, PendingTransactions::ClaimId)
                            .to(Claims::Table, Claims::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // Unique constraint on claim_id - only one pending TX per claim
        manager
            .create_index(
                Index::create()
                    .name("idx_pending_tx_claim_id")
                    .table(PendingTransactions::Table)
                    .col(PendingTransactions::ClaimId)
                    .unique()
                    .to_owned(),
            )
            .await?;

        // Index on status for cleanup queries
        manager
            .create_index(
                Index::create()
                    .name("idx_pending_tx_status")
                    .table(PendingTransactions::Table)
                    .col(PendingTransactions::Status)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(PendingTransactions::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum PendingTransactions {
    Table,
    Id,
    ClaimId,
    TxId,
    Status,
    CreatedAt,
    ConfirmedAt,
}

#[derive(DeriveIden)]
enum Claims {
    Table,
    Id,
}

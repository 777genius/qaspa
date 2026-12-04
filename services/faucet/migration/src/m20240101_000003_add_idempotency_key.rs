//! Add idempotency_key column to claims table

use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Claims::Table)
                    .add_column(
                        ColumnDef::new(Claims::IdempotencyKey)
                            .string_len(100)
                            .null()
                            .unique_key(),
                    )
                    .to_owned(),
            )
            .await?;

        // Create index for idempotency_key lookups
        manager
            .create_index(
                Index::create()
                    .name("idx_claims_idempotency_key")
                    .table(Claims::Table)
                    .col(Claims::IdempotencyKey)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_index(
                Index::drop()
                    .name("idx_claims_idempotency_key")
                    .table(Claims::Table)
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(Claims::Table)
                    .drop_column(Claims::IdempotencyKey)
                    .to_owned(),
            )
            .await
    }
}

#[derive(DeriveIden)]
enum Claims {
    Table,
    IdempotencyKey,
}

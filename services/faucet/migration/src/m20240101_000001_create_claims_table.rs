//! Create claims table migration

use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(Claims::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(Claims::Id)
                            .uuid()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(Claims::WalletAddress)
                            .string_len(100)
                            .not_null(),
                    )
                    .col(ColumnDef::new(Claims::Amount).big_integer().not_null())
                    .col(ColumnDef::new(Claims::Network).string_len(20).not_null())
                    .col(ColumnDef::new(Claims::TransactionId).string_len(100).null())
                    .col(ColumnDef::new(Claims::Status).string_len(20).not_null())
                    .col(ColumnDef::new(Claims::StatusReason).string_len(500).null())
                    .col(ColumnDef::new(Claims::IpAddress).string_len(45).not_null())
                    .col(
                        ColumnDef::new(Claims::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        ColumnDef::new(Claims::UpdatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        ColumnDef::new(Claims::CompletedAt)
                            .timestamp_with_time_zone()
                            .null(),
                    )
                    .to_owned(),
            )
            .await?;

        // Create indexes
        manager
            .create_index(
                Index::create()
                    .name("idx_claims_wallet_address")
                    .table(Claims::Table)
                    .col(Claims::WalletAddress)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_claims_ip_address")
                    .table(Claims::Table)
                    .col(Claims::IpAddress)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_claims_network")
                    .table(Claims::Table)
                    .col(Claims::Network)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_claims_created_at")
                    .table(Claims::Table)
                    .col(Claims::CreatedAt)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_claims_status")
                    .table(Claims::Table)
                    .col(Claims::Status)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(Claims::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum Claims {
    Table,
    Id,
    WalletAddress,
    Amount,
    Network,
    TransactionId,
    Status,
    StatusReason,
    IpAddress,
    CreatedAt,
    UpdatedAt,
    CompletedAt,
}

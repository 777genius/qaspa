# Итерация 3: Database Infrastructure

## Цель

Настроить SeaORM с PostgreSQL:
- Shared database connection pool
- SeaORM миграции
- SeaORM entities для claims и audit_log
- Repository implementations (adapters)

## Результат

- Работающее подключение к PostgreSQL
- Миграции создают таблицы
- Repositories реализуют domain traits

---

## Шаги

### 3.1 Настроить shared/infrastructure/db

**Файл:** `src/shared/infrastructure/db/mod.rs`

```rust
//! Database connection pool and utilities

mod connection;

pub use connection::{DatabasePool, create_pool};
```

**Файл:** `src/shared/infrastructure/db/connection.rs`

```rust
use anyhow::Result;
use sea_orm::{Database, DatabaseConnection};
use secrecy::ExposeSecret;
use shaku::Interface;

use crate::bootstrap::config::DatabaseConfig;

/// Database pool interface for DI
pub trait DatabasePool: Interface + Send + Sync {
    fn connection(&self) -> &DatabaseConnection;
}

/// SeaORM database pool implementation
pub struct SeaOrmPool {
    conn: DatabaseConnection,
}

impl SeaOrmPool {
    pub fn new(conn: DatabaseConnection) -> Self {
        Self { conn }
    }
}

impl DatabasePool for SeaOrmPool {
    fn connection(&self) -> &DatabaseConnection {
        &self.conn
    }
}

/// Create database connection pool
pub async fn create_pool(config: &DatabaseConfig) -> Result<DatabaseConnection> {
    let mut opt = sea_orm::ConnectOptions::new(config.url.expose_secret());
    opt.max_connections(config.max_connections)
        .min_connections(1)
        .sqlx_logging(true)
        .sqlx_logging_level(tracing::log::LevelFilter::Debug);

    let conn = Database::connect(opt).await?;
    Ok(conn)
}
```

---

### 3.2 Создать migration crate

**Файл:** `migration/Cargo.toml`

```toml
[package]
name = "migration"
version = "0.1.0"
edition = "2021"
publish = false

[dependencies]
async-std = { version = "1", features = ["attributes", "tokio1"] }

[dependencies.sea-orm-migration]
version = "1.1"
features = ["sqlx-postgres", "runtime-tokio-rustls"]
```

**Файл:** `migration/src/lib.rs`

```rust
pub use sea_orm_migration::prelude::*;

mod m20240101_000001_create_claims_table;
mod m20240101_000002_create_audit_log_table;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20240101_000001_create_claims_table::Migration),
            Box::new(m20240101_000002_create_audit_log_table::Migration),
        ]
    }
}
```

**Файл:** `migration/src/main.rs`

```rust
use sea_orm_migration::prelude::*;

#[async_std::main]
async fn main() {
    cli::run_cli(migration::Migrator).await;
}
```

---

### 3.3 Создать миграцию claims

**Файл:** `migration/src/m20240101_000001_create_claims_table.rs`

```rust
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
                    .col(
                        ColumnDef::new(Claims::Amount)
                            .big_integer()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(Claims::Network)
                            .string_len(20)
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(Claims::TransactionId)
                            .string_len(100)
                            .null(),
                    )
                    .col(
                        ColumnDef::new(Claims::Status)
                            .string_len(20)
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(Claims::StatusReason)
                            .string_len(500)
                            .null(),
                    )
                    .col(
                        ColumnDef::new(Claims::IpAddress)
                            .string_len(45)
                            .not_null(),
                    )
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
```

---

### 3.4 Создать миграцию audit_log

**Файл:** `migration/src/m20240101_000002_create_audit_log_table.rs`

```rust
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(AuditLog::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(AuditLog::Id)
                            .uuid()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(AuditLog::Action)
                            .string_len(50)
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(AuditLog::EntityType)
                            .string_len(50)
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(AuditLog::EntityId)
                            .string_len(100)
                            .null(),
                    )
                    .col(
                        ColumnDef::new(AuditLog::IpAddress)
                            .string_len(45)
                            .null(),
                    )
                    .col(
                        ColumnDef::new(AuditLog::Metadata)
                            .json_binary()
                            .null(),
                    )
                    .col(
                        ColumnDef::new(AuditLog::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .to_owned(),
            )
            .await?;

        // Create indexes
        manager
            .create_index(
                Index::create()
                    .name("idx_audit_log_action")
                    .table(AuditLog::Table)
                    .col(AuditLog::Action)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_audit_log_entity")
                    .table(AuditLog::Table)
                    .col(AuditLog::EntityType)
                    .col(AuditLog::EntityId)
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_audit_log_created_at")
                    .table(AuditLog::Table)
                    .col(AuditLog::CreatedAt)
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(AuditLog::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum AuditLog {
    Table,
    Id,
    Action,
    EntityType,
    EntityId,
    IpAddress,
    Metadata,
    CreatedAt,
}
```

---

### 3.5 Создать SeaORM Entity для Claim

**Файл:** `src/features/claim/infrastructure/persistence/mod.rs`

```rust
//! Claim persistence layer

mod entity;
mod repository;

pub use entity::Entity as ClaimEntity;
pub use entity::Model as ClaimModel;
pub use repository::SeaOrmClaimRepository;
```

**Файл:** `src/features/claim/infrastructure/persistence/entity.rs`

```rust
//! Claim SeaORM Entity

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "claims")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub wallet_address: String,
    pub amount: i64,
    pub network: String,
    pub transaction_id: Option<String>,
    pub status: String,
    pub status_reason: Option<String>,
    pub ip_address: String,
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: DateTimeWithTimeZone,
    pub completed_at: Option<DateTimeWithTimeZone>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
```

**Файл:** `src/features/claim/infrastructure/persistence/repository.rs`

```rust
//! Claim Repository Implementation

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use sea_orm::*;
use shaku::Component;

use crate::features::claim::domain::{
    Claim, ClaimError, ClaimId, ClaimRepository, ClaimStatus,
};
use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};
use crate::shared::infrastructure::db::DatabasePool;

use super::entity::{self, ActiveModel, Column, Entity};

/// SeaORM implementation of ClaimRepository
#[derive(Component)]
#[shaku(interface = ClaimRepository)]
pub struct SeaOrmClaimRepository {
    #[shaku(inject)]
    db: Arc<dyn DatabasePool>,
}

#[async_trait]
impl ClaimRepository for SeaOrmClaimRepository {
    async fn save(&self, claim: &Claim) -> Result<(), ClaimError> {
        let (status_str, status_reason) = status_to_db(claim.status());

        let model = ActiveModel {
            id: Set(*claim.id().as_uuid()),
            wallet_address: Set(claim.wallet_address().to_string()),
            amount: Set(claim.amount().as_sompi() as i64),
            network: Set(network_to_string(claim.network())),
            transaction_id: Set(claim.transaction_id().map(|t| t.to_string())),
            status: Set(status_str),
            status_reason: Set(status_reason),
            ip_address: Set(claim.ip_address().to_string()),
            created_at: Set(claim.created_at().into()),
            updated_at: Set(claim.updated_at().into()),
            completed_at: Set(claim.completed_at().map(Into::into)),
        };

        // Upsert
        Entity::insert(model)
            .on_conflict(
                OnConflict::column(Column::Id)
                    .update_columns([
                        Column::TransactionId,
                        Column::Status,
                        Column::StatusReason,
                        Column::UpdatedAt,
                        Column::CompletedAt,
                    ])
                    .to_owned(),
            )
            .exec_without_returning(self.db.connection())
            .await
            .map_err(|e| ClaimError::Persistence(e.to_string()))?;

        Ok(())
    }

    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimError> {
        let result = Entity::find_by_id(*id.as_uuid())
            .one(self.db.connection())
            .await
            .map_err(|e| ClaimError::Persistence(e.to_string()))?;

        match result {
            Some(model) => Ok(Some(model_to_domain(model)?)),
            None => Ok(None),
        }
    }

    async fn find_by_address(
        &self,
        address: &WalletAddress,
        network: &NetworkId,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimError> {
        let results = Entity::find()
            .filter(Column::WalletAddress.eq(address.as_str()))
            .filter(Column::Network.eq(network_to_string(network)))
            .order_by_desc(Column::CreatedAt)
            .limit(limit as u64)
            .all(self.db.connection())
            .await
            .map_err(|e| ClaimError::Persistence(e.to_string()))?;

        results.into_iter().map(model_to_domain).collect()
    }

    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError> {
        let count = Entity::find()
            .filter(Column::WalletAddress.eq(address.as_str()))
            .filter(Column::Network.eq(network_to_string(network)))
            .filter(Column::CreatedAt.gte(since))
            .filter(Column::Status.ne("rejected"))
            .count(self.db.connection())
            .await
            .map_err(|e| ClaimError::Persistence(e.to_string()))?;

        Ok(count)
    }

    async fn count_by_ip_since(
        &self,
        ip: IpAddr,
        network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError> {
        let count = Entity::find()
            .filter(Column::IpAddress.eq(ip.to_string()))
            .filter(Column::Network.eq(network_to_string(network)))
            .filter(Column::CreatedAt.gte(since))
            .filter(Column::Status.ne("rejected"))
            .count(self.db.connection())
            .await
            .map_err(|e| ClaimError::Persistence(e.to_string()))?;

        Ok(count)
    }
}

// === Mapping functions ===

fn model_to_domain(model: entity::Model) -> Result<Claim, ClaimError> {
    let network = NetworkId::from_string(&model.network)
        .ok_or_else(|| ClaimError::Persistence(format!("Invalid network: {}", model.network)))?;

    let address = WalletAddress::new_unchecked(model.wallet_address);
    let status = db_to_status(&model.status, model.status_reason);

    Ok(Claim::from_persistence(
        ClaimId::from_uuid(model.id),
        address,
        Amount::from_sompi(model.amount as u64),
        network,
        status,
        model.transaction_id.map(TransactionId::new),
        model
            .ip_address
            .parse()
            .map_err(|_| ClaimError::Persistence("Invalid IP address".to_string()))?,
        model.created_at.into(),
        model.updated_at.into(),
        model.completed_at.map(Into::into),
    ))
}

fn status_to_db(status: &ClaimStatus) -> (String, Option<String>) {
    match status {
        ClaimStatus::Pending => ("pending".to_string(), None),
        ClaimStatus::Processing => ("processing".to_string(), None),
        ClaimStatus::Submitted => ("submitted".to_string(), None),
        ClaimStatus::Completed => ("completed".to_string(), None),
        ClaimStatus::Failed(reason) => ("failed".to_string(), Some(reason.clone())),
        ClaimStatus::Rejected(reason) => ("rejected".to_string(), Some(reason.clone())),
    }
}

fn db_to_status(status: &str, reason: Option<String>) -> ClaimStatus {
    match status {
        "pending" => ClaimStatus::Pending,
        "processing" => ClaimStatus::Processing,
        "submitted" => ClaimStatus::Submitted,
        "completed" => ClaimStatus::Completed,
        "failed" => ClaimStatus::Failed(reason.unwrap_or_default()),
        "rejected" => ClaimStatus::Rejected(reason.unwrap_or_default()),
        _ => ClaimStatus::Failed(format!("Unknown status: {}", status)),
    }
}

fn network_to_string(network: &NetworkId) -> String {
    network.to_string()
}
```

---

### 3.6 Создать SeaORM Entity для Audit

**Файл:** `src/features/audit/infrastructure/mod.rs`

```rust
//! Audit infrastructure layer

mod entity;
mod repository;

pub use entity::Entity as AuditEntity;
pub use entity::Model as AuditModel;
pub use repository::SeaOrmAuditRepository;
```

**Файл:** `src/features/audit/infrastructure/entity.rs`

```rust
//! Audit Log SeaORM Entity

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "audit_log")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub action: String,
    pub entity_type: String,
    pub entity_id: Option<String>,
    pub ip_address: Option<String>,
    pub metadata: Option<Json>,
    pub created_at: DateTimeWithTimeZone,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
```

**Файл:** `src/features/audit/infrastructure/repository.rs`

```rust
//! Audit Repository Implementation

use std::sync::Arc;

use async_trait::async_trait;
use sea_orm::*;
use shaku::Component;

use crate::features::audit::domain::{AuditEntry, AuditRepository};
use crate::shared::infrastructure::db::DatabasePool;

use super::entity::{ActiveModel, Entity};

/// SeaORM implementation of AuditRepository
#[derive(Component)]
#[shaku(interface = AuditRepository)]
pub struct SeaOrmAuditRepository {
    #[shaku(inject)]
    db: Arc<dyn DatabasePool>,
}

#[async_trait]
impl AuditRepository for SeaOrmAuditRepository {
    async fn save(&self, entry: &AuditEntry) -> Result<(), anyhow::Error> {
        let model = ActiveModel {
            id: Set(entry.id()),
            action: Set(entry.action().as_str().to_string()),
            entity_type: Set(entry.entity_type().to_string()),
            entity_id: Set(entry.entity_id().map(String::from)),
            ip_address: Set(entry.ip_address().map(|ip| ip.to_string())),
            metadata: Set(entry.metadata().cloned()),
            created_at: Set(entry.created_at().into()),
        };

        Entity::insert(model)
            .exec_without_returning(self.db.connection())
            .await?;

        Ok(())
    }
}
```

---

### 3.7 Обновить bootstrap для миграций

**Файл:** `src/bootstrap/server.rs` (обновление)

```rust
use std::net::SocketAddr;
use anyhow::Result;
use sea_orm_migration::MigratorTrait;
use tracing::info;

use super::config::AppConfig;
use crate::api;
use crate::shared::infrastructure::db;

pub async fn run(config: AppConfig) -> Result<()> {
    // 1. Create database pool
    let db_conn = db::create_pool(&config.database).await?;
    info!("Database connected");

    // 2. Run migrations
    migration::Migrator::up(&db_conn, None).await?;
    info!("Migrations applied");

    // 3. Build router
    let app = api::router::build_router();

    // 4. Start server
    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port)
        .parse()?;

    info!("Starting server on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
```

---

### 3.8 Обновить Repository traits для shaku Interface

**Файл:** `src/features/audit/domain/repository.rs` (обновление)

```rust
use async_trait::async_trait;
use shaku::Interface;

use super::AuditEntry;

#[async_trait]
pub trait AuditRepository: Interface + Send + Sync {
    async fn save(&self, entry: &AuditEntry) -> Result<(), anyhow::Error>;
}
```

**Файл:** `src/features/claim/domain/repository.rs` (обновление)

```rust
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use shaku::Interface;

use crate::shared::domain::value_objects::{NetworkId, WalletAddress};

use super::{Claim, ClaimError, ClaimId};

#[async_trait]
pub trait ClaimRepository: Interface + Send + Sync {
    async fn save(&self, claim: &Claim) -> Result<(), ClaimError>;
    async fn find_by_id(&self, id: &ClaimId) -> Result<Option<Claim>, ClaimError>;
    async fn find_by_address(
        &self,
        address: &WalletAddress,
        network: &NetworkId,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimError>;
    async fn count_by_address_since(
        &self,
        address: &WalletAddress,
        network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError>;
    async fn count_by_ip_since(
        &self,
        ip: std::net::IpAddr,
        network: &NetworkId,
        since: DateTime<Utc>,
    ) -> Result<u64, ClaimError>;
}
```

---

## Проверка

```bash
# 1. Запустить PostgreSQL через Docker
docker run -d \
  --name faucet-postgres \
  -e POSTGRES_USER=faucet \
  -e POSTGRES_PASSWORD=faucet \
  -e POSTGRES_DB=faucet \
  -p 5432:5432 \
  postgres:16

# 2. Запустить миграции
cd services/faucet
cargo run -p migration -- up

# 3. Проверить таблицы через psql
psql -h localhost -U faucet -d faucet -c "\dt"

# 4. Сборка проекта
cargo build
```

---

## Database Schema (результат)

```sql
-- claims table
CREATE TABLE claims (
    id UUID PRIMARY KEY,
    wallet_address VARCHAR(100) NOT NULL,
    amount BIGINT NOT NULL,
    network VARCHAR(20) NOT NULL,
    transaction_id VARCHAR(100),
    status VARCHAR(20) NOT NULL,
    status_reason VARCHAR(500),
    ip_address VARCHAR(45) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_claims_wallet_address ON claims(wallet_address);
CREATE INDEX idx_claims_ip_address ON claims(ip_address);
CREATE INDEX idx_claims_network ON claims(network);
CREATE INDEX idx_claims_created_at ON claims(created_at);
CREATE INDEX idx_claims_status ON claims(status);

-- audit_log table
CREATE TABLE audit_log (
    id UUID PRIMARY KEY,
    action VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(100),
    ip_address VARCHAR(45),
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_log_action ON audit_log(action);
CREATE INDEX idx_audit_log_entity ON audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_log_created_at ON audit_log(created_at);
```

---

## Checklist

- [ ] shared/infrastructure/db создан с connection pool
- [ ] migration crate создан
- [ ] Миграция claims создана
- [ ] Миграция audit_log создана
- [ ] SeaORM Entity для Claim создан
- [ ] SeaORM Entity для Audit создан
- [ ] SeaOrmClaimRepository реализует ClaimRepository trait
- [ ] SeaOrmAuditRepository реализует AuditRepository trait
- [ ] Traits имеют Interface для shaku
- [ ] Миграции успешно применяются
- [ ] `cargo build` проходит

---

## Следующий шаг

→ Перейти к `04-infrastructure-kaspa.md`

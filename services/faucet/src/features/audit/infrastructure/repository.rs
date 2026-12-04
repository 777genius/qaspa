//! Audit Repository Implementation (SeaORM)

use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use sea_orm::*;
use shaku::Component;

use crate::features::audit::domain::{
    AuditAction, AuditEntry, AuditEntryId, AuditRepository, AuditRepositoryError, EntityType,
};
use crate::shared::infrastructure::db::DatabasePool;

use super::entity::{ActiveModel, Column, Entity};

/// SeaORM implementation of AuditRepository.
#[derive(Component)]
#[shaku(interface = AuditRepository)]
pub struct SeaOrmAuditRepository {
    #[shaku(inject)]
    db: Arc<dyn DatabasePool>,
}

#[async_trait]
impl AuditRepository for SeaOrmAuditRepository {
    async fn save(&self, entry: &AuditEntry) -> Result<(), AuditRepositoryError> {
        let metadata_json = if entry.metadata().is_empty() {
            None
        } else {
            Some(serde_json::to_value(entry.metadata()).map_err(|e| {
                AuditRepositoryError::serialization(e.to_string())
            })?)
        };

        let model = ActiveModel {
            id: Set(*entry.id().as_uuid()),
            action: Set(entry.action().as_str().to_string()),
            entity_type: Set(entry.entity_type().as_str().to_string()),
            entity_id: Set(entry.entity_id().map(String::from)),
            ip_address: Set(entry.ip_address().map(|ip| ip.to_string())),
            metadata: Set(metadata_json),
            created_at: Set(entry.created_at().into()),
        };

        Entity::insert(model)
            .exec_without_returning(self.db.connection())
            .await
            .map_err(|e| AuditRepositoryError::query(e.to_string()))?;

        Ok(())
    }

    async fn find_by_id(
        &self,
        id: &AuditEntryId,
    ) -> Result<Option<AuditEntry>, AuditRepositoryError> {
        let result = Entity::find_by_id(*id.as_uuid())
            .one(self.db.connection())
            .await
            .map_err(|e| AuditRepositoryError::query(e.to_string()))?;

        match result {
            Some(model) => Ok(Some(model_to_domain(model)?)),
            None => Ok(None),
        }
    }

    async fn find_by_entity(
        &self,
        entity_type: &EntityType,
        entity_id: &str,
        limit: u32,
    ) -> Result<Vec<AuditEntry>, AuditRepositoryError> {
        let results = Entity::find()
            .filter(Column::EntityType.eq(entity_type.as_str()))
            .filter(Column::EntityId.eq(entity_id))
            .order_by_desc(Column::CreatedAt)
            .limit(limit as u64)
            .all(self.db.connection())
            .await
            .map_err(|e| AuditRepositoryError::query(e.to_string()))?;

        results.into_iter().map(model_to_domain).collect()
    }

    async fn find_by_action(
        &self,
        action: AuditAction,
        since: Option<DateTime<Utc>>,
        limit: u32,
    ) -> Result<Vec<AuditEntry>, AuditRepositoryError> {
        let mut query = Entity::find().filter(Column::Action.eq(action.as_str()));

        if let Some(since_dt) = since {
            query = query.filter(Column::CreatedAt.gte(since_dt));
        }

        let results = query
            .order_by_desc(Column::CreatedAt)
            .limit(limit as u64)
            .all(self.db.connection())
            .await
            .map_err(|e| AuditRepositoryError::query(e.to_string()))?;

        results.into_iter().map(model_to_domain).collect()
    }

    async fn get_recent(&self, limit: u32) -> Result<Vec<AuditEntry>, AuditRepositoryError> {
        let results = Entity::find()
            .order_by_desc(Column::CreatedAt)
            .limit(limit as u64)
            .all(self.db.connection())
            .await
            .map_err(|e| AuditRepositoryError::query(e.to_string()))?;

        results.into_iter().map(model_to_domain).collect()
    }

    async fn count_by_action_since(
        &self,
        action: AuditAction,
        since: DateTime<Utc>,
    ) -> Result<u64, AuditRepositoryError> {
        let count = Entity::find()
            .filter(Column::Action.eq(action.as_str()))
            .filter(Column::CreatedAt.gte(since))
            .count(self.db.connection())
            .await
            .map_err(|e| AuditRepositoryError::query(e.to_string()))?;

        Ok(count)
    }
}

/// Convert database model to domain entity.
fn model_to_domain(model: super::entity::Model) -> Result<AuditEntry, AuditRepositoryError> {
    let action = AuditAction::parse(&model.action).ok_or_else(|| {
        AuditRepositoryError::serialization(format!("Invalid action: {}", model.action))
    })?;

    let entity_type = EntityType::parse(&model.entity_type).ok_or_else(|| {
        AuditRepositoryError::serialization(format!("Invalid entity type: {}", model.entity_type))
    })?;

    let ip_address = model
        .ip_address
        .as_ref()
        .map(|ip| ip.parse())
        .transpose()
        .map_err(|_| AuditRepositoryError::serialization("Invalid IP address"))?;

    let metadata = model
        .metadata
        .map(|json| {
            serde_json::from_value(json)
                .map_err(|e| AuditRepositoryError::serialization(e.to_string()))
        })
        .transpose()?
        .unwrap_or_default();

    Ok(AuditEntry::reconstruct(
        AuditEntryId::from_uuid(model.id),
        action,
        entity_type,
        model.entity_id,
        ip_address,
        metadata,
        model.created_at.with_timezone(&Utc),
    ))
}

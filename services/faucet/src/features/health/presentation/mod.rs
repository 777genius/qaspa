//! Health presentation layer
//!
//! Provides `/health` and `/ready` endpoints for Kubernetes-style health checks.

mod handlers;

pub use handlers::{
    detailed_health_check, health_check, readiness_check,
    simple_health_check, simple_readiness_check,
};

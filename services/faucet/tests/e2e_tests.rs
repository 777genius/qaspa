//! E2E Tests Entry Point
//!
//! Comprehensive end-to-end tests for the qaspa-faucet API.
//! Uses testcontainers for PostgreSQL and Redis.

#[path = "e2e/common/mod.rs"]
mod common;

// Iteration 01: Infrastructure & Health
#[path = "e2e/health_tests.rs"]
mod health_tests;

#[path = "e2e/metrics_tests.rs"]
mod metrics_tests;

// Iteration 02: Public Endpoints
#[path = "e2e/status_tests.rs"]
mod status_tests;

#[path = "e2e/claim_tests.rs"]
mod claim_tests;

#[path = "e2e/history_tests.rs"]
mod history_tests;

// Iteration 03: Admin API
#[path = "e2e/admin_auth_tests.rs"]
mod admin_auth_tests;

#[path = "e2e/admin_stats_tests.rs"]
mod admin_stats_tests;

#[path = "e2e/admin_rate_limit_tests.rs"]
mod admin_rate_limit_tests;

#[path = "e2e/admin_whitelist_tests.rs"]
mod admin_whitelist_tests;

// Integration tests with real containers
#[path = "e2e/integration/mod.rs"]
mod integration;

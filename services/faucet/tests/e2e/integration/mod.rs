//! Integration tests with real containers
//!
//! These tests use testcontainers for PostgreSQL and Redis,
//! providing true end-to-end testing of data persistence
//! and distributed operations.

pub mod concurrent_tests;
pub mod persistence_tests;
pub mod rate_limit_tests;

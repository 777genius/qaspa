//! Admin presentation layer
//!
//! HTTP handlers, routes, DTOs, and middleware for admin API.

pub mod dto;
pub mod handlers;
pub mod middleware;
pub mod routes;

pub use handlers::AdminState;
pub use routes::admin_routes;

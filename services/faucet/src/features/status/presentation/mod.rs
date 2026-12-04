//! Status presentation layer
//!
//! HTTP handlers, DTOs, and routes for status feature.

mod dto;
mod handlers;
mod routes;

pub use dto::StatusResponse;
pub use handlers::get_status;
pub use routes::status_routes;

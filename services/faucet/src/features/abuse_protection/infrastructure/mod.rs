//! Abuse Protection Infrastructure

mod maxmind_ip_intelligence;
mod noop_ip_intelligence;

pub use maxmind_ip_intelligence::*;
pub use noop_ip_intelligence::*;

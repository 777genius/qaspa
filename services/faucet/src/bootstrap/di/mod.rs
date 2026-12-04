//! Dependency Injection module
//!
//! Shaku-based DI container for qaspa-faucet.

mod builder;
mod infrastructure;
mod kaspa_registry;
mod module;

pub use builder::build_module;
pub use infrastructure::{
    DatabasePoolComponent, DatabasePoolComponentParameters,
    RedisPoolComponent, RedisPoolComponentParameters,
};
pub use kaspa_registry::{
    KaspaRegistry, KaspaRegistryComponent, KaspaRegistryComponentParameters,
    KaspaRegistryBuilder, NetworkEntry,
};
pub use module::FaucetModule;

//! Captcha Verification Feature
//!
//! Provides CAPTCHA verification using Cloudflare Turnstile.

pub mod application;
pub mod infrastructure;

// Re-exports
pub use application::ports::{CaptchaConfig, CaptchaError, CaptchaVerifierPort, CaptchaVerifyResult};
pub use infrastructure::TurnstileClient;

#[cfg(test)]
pub use infrastructure::MockCaptchaVerifier;

//! Captcha infrastructure
//!
//! Contains Cloudflare Turnstile CAPTCHA implementation.

mod turnstile;

pub use turnstile::TurnstileClient;

#[cfg(test)]
pub use turnstile::test_support::MockCaptchaVerifier;

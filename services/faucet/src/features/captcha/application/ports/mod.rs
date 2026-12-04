//! Captcha application ports
//!
//! Contains the CAPTCHA verifier port interface.

mod captcha_verifier;

pub use captcha_verifier::{CaptchaConfig, CaptchaError, CaptchaVerifierPort, CaptchaVerifyResult};

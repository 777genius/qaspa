//! Amount value object - represents SOMPI amounts

use std::fmt;

use serde::{Deserialize, Serialize};

/// Amount in SOMPI (1 KASPA = 100_000_000 SOMPI).
///
/// Immutable value object with safe arithmetic operations.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Amount(u64);

impl Amount {
    /// Conversion factor: 1 KAS = 100,000,000 SOMPI
    pub const SOMPI_PER_KASPA: u64 = 100_000_000;

    /// Zero amount.
    pub const ZERO: Self = Self(0);

    /// Create amount from SOMPI value.
    pub const fn from_sompi(sompi: u64) -> Self {
        Self(sompi)
    }

    /// Create amount from KASPA (whole units).
    ///
    /// # Panics
    /// Panics on overflow if kaspa > 184_467_440_737 (about 184 billion KAS).
    /// Use `checked_from_kaspa` for fallible conversion.
    pub const fn from_kaspa(kaspa: u64) -> Self {
        Self(kaspa * Self::SOMPI_PER_KASPA)
    }

    /// Checked creation from KASPA - returns None on overflow.
    pub fn checked_from_kaspa(kaspa: u64) -> Option<Self> {
        kaspa.checked_mul(Self::SOMPI_PER_KASPA).map(Self)
    }

    /// Get value in SOMPI.
    pub const fn as_sompi(&self) -> u64 {
        self.0
    }

    /// Get value in KASPA (may lose precision for fractional amounts).
    pub fn as_kaspa(&self) -> f64 {
        self.0 as f64 / Self::SOMPI_PER_KASPA as f64
    }

    /// Check if amount is zero.
    pub const fn is_zero(&self) -> bool {
        self.0 == 0
    }

    /// Checked addition - returns None on overflow.
    pub fn checked_add(self, other: Amount) -> Option<Amount> {
        self.0.checked_add(other.0).map(Amount)
    }

    /// Checked subtraction - returns None on underflow.
    pub fn checked_sub(self, other: Amount) -> Option<Amount> {
        self.0.checked_sub(other.0).map(Amount)
    }

    /// Checked multiplication - returns None on overflow.
    pub fn checked_mul(self, multiplier: u64) -> Option<Amount> {
        self.0.checked_mul(multiplier).map(Amount)
    }

    /// Saturating addition - clamps to MAX on overflow.
    pub fn saturating_add(self, other: Amount) -> Amount {
        Amount(self.0.saturating_add(other.0))
    }

    /// Saturating subtraction - clamps to 0 on underflow.
    pub fn saturating_sub(self, other: Amount) -> Amount {
        Amount(self.0.saturating_sub(other.0))
    }
}

impl fmt::Display for Amount {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:.8} KAS", self.as_kaspa())
    }
}

impl From<u64> for Amount {
    fn from(sompi: u64) -> Self {
        Self::from_sompi(sompi)
    }
}

impl From<Amount> for u64 {
    fn from(amount: Amount) -> Self {
        amount.0
    }
}

impl Default for Amount {
    fn default() -> Self {
        Self::ZERO
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_from_sompi() {
        let amount = Amount::from_sompi(100_000_000);
        assert_eq!(amount.as_sompi(), 100_000_000);
        assert_eq!(amount.as_kaspa(), 1.0);
    }

    #[test]
    fn test_from_kaspa() {
        let amount = Amount::from_kaspa(10);
        assert_eq!(amount.as_sompi(), 1_000_000_000);
        assert_eq!(amount.as_kaspa(), 10.0);
    }

    #[test]
    fn test_checked_add() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        let result = a.checked_add(b);
        assert_eq!(result.unwrap().as_sompi(), 300);
    }

    #[test]
    fn test_checked_sub() {
        let a = Amount::from_sompi(300);
        let b = Amount::from_sompi(100);
        let result = a.checked_sub(b);
        assert_eq!(result.unwrap().as_sompi(), 200);
    }

    #[test]
    fn test_checked_sub_overflow() {
        let a = Amount::from_sompi(100);
        let b = Amount::from_sompi(200);
        let result = a.checked_sub(b);
        assert!(result.is_none());
    }

    #[test]
    fn test_display() {
        let amount = Amount::from_kaspa(1);
        assert_eq!(format!("{}", amount), "1.00000000 KAS");
    }
}

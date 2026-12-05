use crate::events::Events;
use crate::imports::*;
use crate::metrics::MasterMetrics;
use crate::settings::WalletSettings;
use crate::wallet::Wallet;
use kaspa_wallet_keys::keypair_mldsa::MasterAnchor;
use std::sync::Weak;

fn is_within_warning_window(current_daa_score: u64, valid_until_daa: u64, warn_window_daa: u64) -> bool {
    current_daa_score < valid_until_daa && current_daa_score.saturating_add(warn_window_daa) >= valid_until_daa
}

pub struct DelegationExpiryWatcher {
    wallet: Weak<Wallet>,
}

impl DelegationExpiryWatcher {
    pub fn new(wallet: Arc<Wallet>) -> Self {
        Self { wallet: Arc::downgrade(&wallet) }
    }

    pub async fn on_daa_score_change(&self, current_daa_score: u64) -> Result<()> {
        let Some(wallet) = self.wallet.upgrade() else {
            return Ok(());
        };
        let warn_window = wallet.settings().get::<u64>(WalletSettings::DelegationWarnWindowDaa).unwrap_or(1_000);

        for (id, rec) in wallet.delegation_store().active_records() {
            if let Some(until) = rec.valid_until_daa {
                if current_daa_score >= until {
                    continue;
                }

                if is_within_warning_window(current_daa_score, until, warn_window) && !rec.warned_recently(current_daa_score, warn_window) {
                    wallet.delegation_store().mark_warned_at(id, current_daa_score);
                    let _ = wallet.notify(Events::MasterDelegationExpiringSoon {
                            account_id: rec.account_id,
                            delegation_id: id.0,
                            anchor: rec.anchor,
                            valid_until_daa: until,
                            current_daa_score,
                            warn_window_daa: warn_window,
                        })
                        .await;
                    MasterMetrics::global().inc_delegations_expiring_soon();
                    log_warn!(
                        "Master delegation expiring soon: master_anchor={} delegation_id={} valid_until_daa={} current_daa_score={} warn_window_daa={}",
                        crate::account::variants::mldsa_master::format_master_anchor_short(&MasterAnchor::new(rec.anchor)),
                        id.0,
                        until,
                        current_daa_score,
                        warn_window
                    );
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::is_within_warning_window;

    #[test]
    fn delegation_warning_window_handles_normal_boundaries() {
        assert!(is_within_warning_window(100, 110, 10));
        assert!(!is_within_warning_window(99, 110, 10));
        assert!(!is_within_warning_window(110, 110, 10));
        assert!(!is_within_warning_window(111, 110, 10));
    }

    #[test]
    fn delegation_warning_window_saturates_near_u64_max() {
        assert!(is_within_warning_window(u64::MAX - 5, u64::MAX - 1, 10));
        assert!(is_within_warning_window(u64::MAX - 1, u64::MAX, 1));
        assert!(!is_within_warning_window(u64::MAX, u64::MAX, u64::MAX));
    }
}

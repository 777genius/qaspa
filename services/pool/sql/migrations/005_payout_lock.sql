-- Migration: 005_payout_lock
-- Description: Add payout locking to prevent double payouts
-- Date: 2025-12-29

BEGIN;

-- =============================================================================
-- ADD PAYOUT LOCKING FIELDS TO MINERS
-- =============================================================================

-- Add columns for payout locking (prevents double payouts on crash)
ALTER TABLE miners_balance
    ADD COLUMN IF NOT EXISTS payout_locked BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS payout_locked_at TIMESTAMP WITH TIME ZONE;

-- Index for finding locked miners (useful for cleanup)
CREATE INDEX IF NOT EXISTS idx_miners_balance_payout_locked
    ON miners_balance(payout_locked_at)
    WHERE payout_locked = true;

-- =============================================================================
-- HELPER FUNCTIONS
-- =============================================================================

-- Function to atomically lock miners for payout
-- Returns the count of successfully locked miners
CREATE OR REPLACE FUNCTION lock_miners_for_payout(
    p_miner_ids TEXT[]
)
RETURNS INTEGER AS $$
DECLARE
    v_locked_count INTEGER;
BEGIN
    UPDATE miners_balance
    SET
        payout_locked = true,
        payout_locked_at = NOW()
    WHERE miner_id = ANY(p_miner_ids)
      AND payout_locked = false;

    GET DIAGNOSTICS v_locked_count = ROW_COUNT;
    RETURN v_locked_count;
END;
$$ LANGUAGE plpgsql;

-- Function to unlock miners after payout
CREATE OR REPLACE FUNCTION unlock_miners(
    p_miner_ids TEXT[]
)
RETURNS INTEGER AS $$
DECLARE
    v_unlocked_count INTEGER;
BEGIN
    UPDATE miners_balance
    SET
        payout_locked = false,
        payout_locked_at = NULL
    WHERE miner_id = ANY(p_miner_ids);

    GET DIAGNOSTICS v_unlocked_count = ROW_COUNT;
    RETURN v_unlocked_count;
END;
$$ LANGUAGE plpgsql;

-- Function to cleanup stale locks (for crash recovery)
-- Unlocks miners locked more than specified minutes ago
CREATE OR REPLACE FUNCTION cleanup_stale_payout_locks(
    p_max_age_minutes INTEGER DEFAULT 10
)
RETURNS INTEGER AS $$
DECLARE
    v_cleaned_count INTEGER;
BEGIN
    UPDATE miners_balance
    SET
        payout_locked = false,
        payout_locked_at = NULL
    WHERE payout_locked = true
      AND payout_locked_at < NOW() - (p_max_age_minutes || ' minutes')::INTERVAL;

    GET DIAGNOSTICS v_cleaned_count = ROW_COUNT;
    RETURN v_cleaned_count;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- RECORD MIGRATION
-- =============================================================================

INSERT INTO schema_migrations (version)
VALUES ('005_payout_lock')
ON CONFLICT (version) DO NOTHING;

COMMIT;

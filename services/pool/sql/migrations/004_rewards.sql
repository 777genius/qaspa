-- Migration: 004_rewards
-- Description: Add reward distribution and PPLNS support
-- Date: 2025-12-27

BEGIN;

-- =============================================================================
-- REWARD DISTRIBUTIONS
-- =============================================================================

-- Track reward distributions for each confirmed block
CREATE TABLE IF NOT EXISTS reward_distributions (
    id BIGSERIAL PRIMARY KEY,

    -- Block reference
    block_hash VARCHAR(255) NOT NULL UNIQUE,
    block_id INTEGER REFERENCES blocks(id),

    -- Strategy used
    strategy_name VARCHAR(50) NOT NULL,

    -- Amounts (in sompi)
    block_reward BIGINT NOT NULL,
    pool_fee_amount BIGINT NOT NULL,
    total_distributed BIGINT NOT NULL,
    dust_amount BIGINT NOT NULL DEFAULT 0,

    -- Stats
    miner_count INTEGER NOT NULL,
    share_count INTEGER,
    window_difficulty BIGINT,
    calculation_time_ms DOUBLE PRECISION,

    -- Metadata (JSON for flexibility)
    metadata JSONB,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reward_distributions_created
    ON reward_distributions(created_at DESC);

CREATE INDEX idx_reward_distributions_strategy
    ON reward_distributions(strategy_name);

-- =============================================================================
-- MINER REWARDS
-- =============================================================================

-- Individual miner rewards for each distribution
CREATE TABLE IF NOT EXISTS miner_rewards (
    id BIGSERIAL PRIMARY KEY,

    -- References
    distribution_id BIGINT NOT NULL REFERENCES reward_distributions(id) ON DELETE CASCADE,
    miner_id VARCHAR(255) NOT NULL,

    -- Reward details
    amount BIGINT NOT NULL,
    share_count INTEGER,
    share_difficulty BIGINT,
    share_percentage DECIMAL(8, 4),

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_miner_rewards_distribution
    ON miner_rewards(distribution_id);

CREATE INDEX idx_miner_rewards_miner
    ON miner_rewards(miner_id);

CREATE INDEX idx_miner_rewards_miner_created
    ON miner_rewards(miner_id, created_at DESC);

-- =============================================================================
-- SHARES INDEX FOR PPLNS
-- =============================================================================

-- Optimized index for PPLNS window queries
-- Allows efficient retrieval of last N shares by DAA score
-- Note: Removed CONCURRENTLY to allow running in transaction
CREATE INDEX IF NOT EXISTS idx_shares_pplns_window
    ON shares(block_daa_score DESC NULLS LAST, miner_id, difficulty)
    WHERE is_valid = true;

-- Index for share aggregation by miner
CREATE INDEX IF NOT EXISTS idx_shares_miner_daa
    ON shares(miner_id, block_daa_score DESC NULLS LAST)
    WHERE is_valid = true;

-- =============================================================================
-- UPDATE BLOCKS TABLE
-- =============================================================================

-- Add columns for reward distribution tracking
ALTER TABLE blocks
    ADD COLUMN IF NOT EXISTS rewards_distributed BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS rewards_distributed_at TIMESTAMP WITH TIME ZONE;

-- Index for finding blocks pending reward distribution
CREATE INDEX IF NOT EXISTS idx_blocks_rewards_pending
    ON blocks(found_at)
    WHERE rewards_distributed = false AND status = 'CONFIRMED';

-- =============================================================================
-- UPDATE MINERS_BALANCE TABLE
-- =============================================================================

-- Add last_reward_at for tracking
ALTER TABLE miners_balance
    ADD COLUMN IF NOT EXISTS last_reward_at TIMESTAMP WITH TIME ZONE;

-- Index for miners with positive balance (payout candidates)
CREATE INDEX IF NOT EXISTS idx_miners_balance_payout_candidates
    ON miners_balance(balance DESC)
    WHERE balance > 0;

-- =============================================================================
-- HELPER FUNCTIONS
-- =============================================================================

-- Function to get share window for PPLNS
CREATE OR REPLACE FUNCTION get_pplns_share_window(
    p_max_daa_score BIGINT,
    p_window_size INTEGER
)
RETURNS TABLE (
    miner_id VARCHAR(255),
    share_count BIGINT,
    total_difficulty DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    WITH window_shares AS (
        SELECT s.miner_id, s.difficulty
        FROM shares s
        WHERE s.is_valid = true
          AND (s.block_daa_score IS NULL OR s.block_daa_score <= p_max_daa_score)
        ORDER BY s.id DESC
        LIMIT p_window_size
    )
    SELECT
        ws.miner_id,
        COUNT(*)::BIGINT as share_count,
        SUM(ws.difficulty) as total_difficulty
    FROM window_shares ws
    GROUP BY ws.miner_id;
END;
$$ LANGUAGE plpgsql;

-- Function to atomically increment miner balance
CREATE OR REPLACE FUNCTION increment_miner_balance(
    p_miner_id VARCHAR(255),
    p_amount BIGINT
)
RETURNS BIGINT AS $$
DECLARE
    v_new_balance BIGINT;
BEGIN
    UPDATE miners_balance
    SET
        balance = balance + p_amount,
        total_earned = total_earned + p_amount,
        last_reward_at = NOW()
    WHERE miner_id = p_miner_id
    RETURNING balance INTO v_new_balance;

    RETURN v_new_balance;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- RECORD MIGRATION
-- =============================================================================

INSERT INTO schema_migrations (version)
VALUES ('004_rewards')
ON CONFLICT (version) DO NOTHING;

COMMIT;

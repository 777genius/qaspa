-- Migration 003: Hashrate History
-- Stores periodic hashrate snapshots for miners to enable history charts

-- =============================================================================
-- HASHRATE HISTORY TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS hashrate_history (
    id BIGSERIAL PRIMARY KEY,

    -- Miner identifier
    miner_id VARCHAR(255) NOT NULL,

    -- Hashrate data (in H/s)
    hashrate DOUBLE PRECISION NOT NULL,
    reported_hashrate DOUBLE PRECISION,

    -- Worker count at snapshot time
    active_workers INTEGER NOT NULL DEFAULT 1,

    -- Shares in the aggregation window
    shares_count INTEGER NOT NULL DEFAULT 0,

    -- Timestamp (aggregation moment)
    recorded_at TIMESTAMP NOT NULL DEFAULT NOW(),

    -- Aggregation period in minutes (for flexibility: 5min, 1hour, etc.)
    period_minutes INTEGER NOT NULL DEFAULT 5
);

-- =============================================================================
-- INDEXES FOR HASHRATE HISTORY
-- =============================================================================

-- Primary lookup by miner
CREATE INDEX IF NOT EXISTS idx_hashrate_history_miner
    ON hashrate_history(miner_id);

-- Efficient time-series queries for a specific miner
CREATE INDEX IF NOT EXISTS idx_hashrate_history_miner_time
    ON hashrate_history(miner_id, recorded_at DESC);

-- General time-based cleanup queries
CREATE INDEX IF NOT EXISTS idx_hashrate_history_recorded
    ON hashrate_history(recorded_at);

-- Composite index for period queries
CREATE INDEX IF NOT EXISTS idx_hashrate_history_lookup
    ON hashrate_history(miner_id, recorded_at, period_minutes);

-- =============================================================================
-- ADDITIONAL INDEXES FOR PUBLIC MINER API
-- =============================================================================

-- Fast lookup by payout_address (for public API queries by address)
CREATE INDEX IF NOT EXISTS idx_miners_balance_payout_address
    ON miners_balance(payout_address)
    WHERE payout_address IS NOT NULL;

-- Blocks by miner for recent blocks query (ordered by found_at)
CREATE INDEX IF NOT EXISTS idx_blocks_miner_found
    ON blocks(miner_id, found_at DESC);

-- Payouts by miner for history queries (stealth)
CREATE INDEX IF NOT EXISTS idx_stealth_payouts_miner_created
    ON stealth_payouts(miner_id, created_at DESC);

-- Payouts by miner for history queries (regular)
CREATE INDEX IF NOT EXISTS idx_regular_payouts_miner_created
    ON regular_payouts(miner_id, created_at DESC);

-- =============================================================================
-- MIGRATION RECORD
-- =============================================================================

INSERT INTO schema_migrations (version) VALUES ('003_hashrate_history')
ON CONFLICT (version) DO NOTHING;

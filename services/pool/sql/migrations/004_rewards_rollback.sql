-- Rollback: 004_rewards
-- Description: Remove reward distribution and PPLNS support
-- Date: 2025-12-27

BEGIN;

-- Drop helper functions
DROP FUNCTION IF EXISTS increment_miner_balance(VARCHAR, BIGINT);
DROP FUNCTION IF EXISTS get_pplns_share_window(BIGINT, INTEGER);

-- Remove new columns from miners_balance
ALTER TABLE miners_balance
    DROP COLUMN IF EXISTS last_reward_at;

-- Remove new columns from blocks
ALTER TABLE blocks
    DROP COLUMN IF EXISTS rewards_distributed,
    DROP COLUMN IF EXISTS rewards_distributed_at;

-- Drop new tables (order matters due to FK)
DROP TABLE IF EXISTS miner_rewards;
DROP TABLE IF EXISTS reward_distributions;

-- Drop new indexes
DROP INDEX IF EXISTS idx_shares_pplns_window;
DROP INDEX IF EXISTS idx_shares_miner_daa;
DROP INDEX IF EXISTS idx_blocks_rewards_pending;
DROP INDEX IF EXISTS idx_miners_balance_payout_candidates;

-- Remove migration record
DELETE FROM schema_migrations WHERE version = '004_rewards';

COMMIT;

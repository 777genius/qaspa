-- Migration 002: Block Confirmation and Payout Retry
-- Adds updated_at columns for retry timing and indexes for efficient queries

-- =============================================================================
-- PAYOUTS: Add updated_at column for retry timing
-- =============================================================================

-- Add updated_at to stealth_payouts if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'stealth_payouts' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE stealth_payouts ADD COLUMN updated_at TIMESTAMP DEFAULT NOW();
        -- Backfill with created_at for existing rows
        UPDATE stealth_payouts SET updated_at = created_at WHERE updated_at IS NULL;
        ALTER TABLE stealth_payouts ALTER COLUMN updated_at SET NOT NULL;
    END IF;
END $$;

-- Add updated_at to regular_payouts if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'regular_payouts' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE regular_payouts ADD COLUMN updated_at TIMESTAMP DEFAULT NOW();
        UPDATE regular_payouts SET updated_at = created_at WHERE updated_at IS NULL;
        ALTER TABLE regular_payouts ALTER COLUMN updated_at SET NOT NULL;
    END IF;
END $$;

-- =============================================================================
-- BLOCKS: Add error_message column
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'blocks' AND column_name = 'error_message'
    ) THEN
        ALTER TABLE blocks ADD COLUMN error_message TEXT;
    END IF;
END $$;

-- =============================================================================
-- AUTO-UPDATE TRIGGER for updated_at
-- =============================================================================

-- Create or replace the trigger function
CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing triggers if they exist and recreate
DROP TRIGGER IF EXISTS stealth_payouts_updated ON stealth_payouts;
CREATE TRIGGER stealth_payouts_updated
    BEFORE UPDATE ON stealth_payouts
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

DROP TRIGGER IF EXISTS regular_payouts_updated ON regular_payouts;
CREATE TRIGGER regular_payouts_updated
    BEFORE UPDATE ON regular_payouts
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

-- =============================================================================
-- INDEXES for retry queries
-- =============================================================================

-- Index for failed payouts retry queries (stealth)
CREATE INDEX IF NOT EXISTS idx_stealth_payouts_failed_retry
    ON stealth_payouts(status, retry_count, updated_at)
    WHERE status = 'FAILED';

-- Index for failed payouts retry queries (regular)
CREATE INDEX IF NOT EXISTS idx_regular_payouts_failed_retry
    ON regular_payouts(status, retry_count, updated_at)
    WHERE status = 'FAILED';

-- Index for pending blocks with maturity tracking
CREATE INDEX IF NOT EXISTS idx_blocks_pending_maturity
    ON blocks(status, maturity_daa_score)
    WHERE status = 'PENDING';

-- =============================================================================
-- MIGRATION RECORD
-- =============================================================================

INSERT INTO schema_migrations (version) VALUES ('002_block_confirmation')
ON CONFLICT (version) DO NOTHING;

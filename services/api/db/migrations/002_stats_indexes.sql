-- +goose Up
-- Index for GROUP BY date on address_tx
-- Speeds up active addresses queries by day
CREATE INDEX IF NOT EXISTS idx_address_tx_block_time ON address_tx(block_time);

-- +goose Down
DROP INDEX IF EXISTS idx_address_tx_block_time;

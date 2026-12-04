-- Add PPLNS helper functions for reward distribution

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

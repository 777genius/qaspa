-- =============================================================================
-- SEARCH QUERIES
-- =============================================================================

-- name: ExistsByBlockHash :one
-- Проверяет существование блока по хешу (быстрый EXISTS запрос)
SELECT EXISTS(SELECT 1 FROM blocks WHERE hash = $1) AS exists;

-- name: ExistsByTransactionID :one
-- Проверяет существование транзакции по ID
SELECT EXISTS(SELECT 1 FROM transactions WHERE transaction_id = $1) AS exists;

-- name: HasAddressUTXO :one
-- Проверяет наличие UTXO у адреса
SELECT EXISTS(SELECT 1 FROM utxos WHERE address = $1 LIMIT 1) AS exists;

-- name: HasAddressTransaction :one
-- Проверяет наличие транзакций у адреса
SELECT EXISTS(SELECT 1 FROM address_tx WHERE address = $1 LIMIT 1) AS exists;

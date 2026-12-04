# Qaspa Pool

> Restored development snapshot in the Qaspa monorepo. Production/mainnet readiness is not established; see [service status](../README.md). Historical feature claims below require fresh validation.

Mining pool for Qaspa. The current `qs1` / `qstest1` stealth payout implementation uses secp256k1 ECDH and is **legacy/classical**, not PQ-safe. It MUST NOT be enabled for Qaspa PQ mainnet or described as quantum-resistant.

## Genesis v1 PQ payout direction

See [PQ one-time receive invoice specification](../../docs/plans/PQ_STEALTH_RECEIVE_V1.md).

For PQ mainnet, the pool should use batches of one-time ML-DSA key-hash invoices:
- miner wallet generates fresh invoices and retains all spend private keys;
- pool receives/stores only public invoice descriptors and hashes;
- each payout consumes a unique unused invoice;
- payout reservation/consumption is atomic and idempotent;
- pool never stores miner spend keys or KEM decapsulation keys;
- miner wallet scans/recognizes received outputs and can restore from backup;
- invoice expiry is advisory; late payments remain spendable;
- no invoice is intentionally reused.

The current `STEALTH_PAYOUTS_ENABLED` option controls the legacy ECDH flow only. It must default to disabled for PQ mainnet until a separate PQ invoice batch implementation and live payout E2E are qualified. Do not silently reinterpret `qs1` addresses as PQ invoices.

## Existing snapshot capabilities (unqualified)

- Stratum protocol support.
- Variable difficulty.
- Operations tooling and metrics.
- Historical ECDH stealth payout code.

These are source-level capabilities, not a production qualification. The restored monorepo guide records that pool CI is manual, target formula issues remain, and no live mining/payment E2E has qualified the pool.

## Requirements

- Node.js 22+
- PostgreSQL 16+
- Redis 7+
- Qaspa node with RPC enabled

## Development

Use the scripts in `package.json`; run unit tests separately from live devnet E2E. Before any mainnet work, fix and test target calculation, share accounting, stale/duplicate share handling, block candidate submission, payout idempotency, DB crash recovery, fee accounting, secret management and metrics access.

## Configuration

See `.env.example`. Existing legacy settings:
- `QASPA_WRPC_URL`
- `POOL_ADDRESS`
- `STRATUM_PORT`
- `STEALTH_PAYOUTS_ENABLED` (legacy ECDH only; disabled for PQ mainnet)

## Project structure

```
src/
├── stratum/
├── pool/
├── stealth/      # legacy secp256k1 ECDH; not PQ mainnet
├── treasury/
├── database/
└── monitoring/
```

## License

MIT

# Qaspa Pool

> Restored development snapshot in the Qaspa monorepo. Production/mainnet readiness is not established; see [service status](../README.md). Historical feature claims below require fresh validation.
>
> **Independent-chain qualification:** the current `QaspaNetworkAdapter` still maps `mainnet` to `kaspa:`, `testnet` to `kaspatest:` and `devnet` to `kaspadev:` and passes only the generic `mainnet` / `testnet` / `devnet` NetworkId to `kaspa-wasm`. Its readiness check calls `getServerInfo()` but validates only `isSynced`; it does not compare a configured Qaspa genesis hash or immutable chain ID. The wallet adapter uses the inherited `PrivateKey` / `Generator` transaction path and legacy ScriptPublicKey v16 stealth outputs. This is Kaspa-compatible development behavior, not an independent Qaspa chain identity or a PQ invoice payout path.

Mining pool for Qaspa (Kaspa fork with stealth addresses and MLDSA post-quantum signatures).

## Features

- **Stratum Protocol** - Compatible with standard mining software
- **Stealth Addresses** - Privacy-preserving payouts using `qs1`/`qstest1` addresses
- **Variable Difficulty** - Automatic difficulty adjustment per miner
- **Crescendo Ready** - Supports 10 BPS with proper mass field handling
- **Operations tooling** - Health checks, Prometheus metrics, Grafana dashboards

## Requirements

- Node.js 22+
- PostgreSQL 16+
- Redis 7+
- Qaspa node with RPC enabled

## Quick Start

```bash
# Install dependencies
npm install

# Copy environment config
cp docker/.env.example .env
# Edit .env with your settings

# Run in development mode
npm run dev

# Run tests
npm test

# Build for production
npm run build
```

## Docker Deployment

```bash
# Build and start all services
make build
make start

# View logs
make logs

# Stop
make stop
```

## Configuration

See `.env.example` for all configuration options.

Key settings:

| Variable | Description | Default |
|----------|-------------|---------|
| `QASPA_WRPC_URL` | Qaspa node wRPC endpoint | `ws://localhost:17210` |
| `POOL_ADDRESS` | Pool payout address | Required |
| `STRATUM_PORT` | Stratum server port | `3333` |
| `STEALTH_PAYOUTS_ENABLED` | Legacy secp256k1 ECDH/Schnorr stealth payouts (development only) | `true` for legacy devnet; explicitly set `false` for PQ mainnet |

## Project Structure

```
src/
├── index.ts          # Entry point
├── config/           # Configuration loader
├── stratum/          # Stratum server
├── pool/             # Pool logic
├── stealth/          # Stealth address support
├── treasury/         # Payout management
├── database/         # PostgreSQL
├── monitoring/       # Prometheus metrics
├── types/            # TypeScript types
└── utils/            # Utilities (logger, shutdown)
```

## Development

```bash
# Lint
npm run lint

# Format
npm run format

# Type check
npm run type-check

# Run tests with coverage
npm run test:coverage
```

## License

MIT

## Genesis v1 PQ payout direction

The current `qs1` / `qstest1` stealth payout implementation uses secp256k1 ECDH and is **legacy/classical, not PQ-safe**. It must not be enabled or described as quantum-resistant on PQ mainnet.

For PQ mainnet, follow [PQ one-time receive invoice specification](../../docs/plans/PQ_STEALTH_RECEIVE_V1.md). The proposed miner payout output is the compact 37-byte ML-DSA key-hash script; miner wallets generate fresh one-time invoices and retain private keys. The pool stores public invoice descriptors only, atomically consumes one unique invoice per payout, supports refill/idempotent retries, and never stores miner spend keys. Expiry is advisory; late payouts remain spendable.

The existing `STEALTH_PAYOUTS_ENABLED` flag controls the legacy ECDH flow only. It must default to disabled for PQ mainnet until the distinct invoice-batch implementation and live payout E2E are qualified. Do not reinterpret existing `qs1` addresses as PQ invoices.


Implementation boundary: keep the future PQ invoice inventory and payout records separate from the legacy `StealthPayout` model. The current model persists secp256k1 `ephemeralPubkey`, `viewTag` and `destinationPubkey`; do not overload those fields with ML-DSA key hashes. Use a unique invoice ID/key-hash constraint and atomically reserve each invoice for one logical payout. See the protocol spec for the proposed persistence contract.

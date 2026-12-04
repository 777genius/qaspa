# Qaspa Explorer

React Router 7 + TypeScript frontend for the Qaspa development network. This is a restored development snapshot, not a production-qualified explorer deployment.

## Features in this snapshot

- Block and transaction browsing
- Address lookup and balance/history views
- Mempool and network analytics
- Socket.IO live updates through the Go REST API
- Legacy stealth-output views (secp256k1 ECDH/Schnorr only; **not post-quantum safe**)

The proposed Genesis v1 ML-DSA one-time invoice format is not implemented in this frontend yet. Do not present legacy stealth views as PQ privacy.

## Requirements

- Node.js 22
- A running Qaspa-compatible node/indexer/API stack for live data

## Local development

```bash
npm ci
npm run dev
```

The dev server defaults to http://localhost:5173.

## Configuration

Vite reads these values at build/dev-server startup:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE` | `https://api.qaspa.org` | REST API base URL |
| `VITE_SOCKET_URL` | `https://api.qaspa.org` | Socket.IO origin; client path is `/ws/socket.io` |
| `VITE_NETWORK_ID` | `qaspa-mainnet` | SDK/UI network label; not cryptographic chain identity |
| `VITE_ADDRESS_PREFIX` | `qaspa` | Address prefix used by the UI |
| `VITE_ENABLE_STEALTH` | disabled unless `true` | Shows legacy stealth UI only |

For the local inherited devnet E2E harness, use the workflow's devnet values (`VITE_API_BASE=http://localhost:8080`, `VITE_SOCKET_URL=http://localhost:8080`, `VITE_NETWORK_ID=devnet`, `VITE_ADDRESS_PREFIX=kaspadev`). These values do not establish a unique Qaspa genesis or ChainId.

## Checks

```bash
npm test
npm run typecheck
npm run build
```

Browser smoke tests use Playwright and require the API to be running:

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright starts the frontend dev server on port 5173. The full-stack CI workflow starts the devnet, miners, indexer and API before running the browser suite.

## Docker

The Dockerfile builds the production React Router server. Configure the `VITE_*` build arguments to point at the intended API/network before building; Vite values are embedded at build time. Do not use the default endpoint or `qaspa-mainnet` label as proof of a deployed, independently identified Qaspa mainnet.

## Qualification limits

- No verified production deployment or release artifact is established by this repository snapshot.
- The frontend currently consumes the restored Go API and legacy network data model.
- It does not yet create or decode Genesis v1 PQ invoices, prove ML-DSA spends, or verify a unique immutable Qaspa ChainId.
- Legacy stealth routes must remain clearly labeled as classical cryptography until replaced or disabled for a PQ-only network.

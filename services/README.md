# Qaspa services

These restored development snapshots share the Rust core in the repository root.
They are not mainnet qualified. Historical README claims such as "production-ready"
do not establish release readiness; the pool target formula and faucet placeholder
key derivation are known blockers.

| Directory | Component | Start here |
| --- | --- | --- |
| [`explorer/`](explorer/) | React Router explorer UI | `npm ci && npm run dev` |
| [`api/`](api/) | Go REST API | `make build`; configuration in `.env.example` |
| [`indexer/`](indexer/) | Python block and stealth indexer | `Dockerfile`, `requirements.txt`, `main.py` |
| [`socket/`](socket/) | Python Socket.IO server | `Dockerfile`, `Pipfile`, `main.py` |
| [`pool/`](pool/README.md) | Mining pool and payment processor | Local WASM SDK required; see component README |
| [`faucet/`](faucet/README.md) | Rust faucet API and frontend | `config/`, component README; development only |
| [`e2e-tests/explorer/`](e2e-tests/explorer/README.md) | Full-stack explorer tests | Dedicated testnet and Docker required |
| [`scripts/`](scripts/) | Development and operator helpers | Inspect each script before running |

Run commands from the component directory unless stated otherwise. See the
[monorepo guide](../docs/monorepo.md) for prerequisites, CI limits, and migration
mapping. [`docker-compose.yml`](docker-compose.yml) is the shared development
stack. Inspect its local credentials, ports, volumes, and network selection before
starting it; it does not configure a production deployment.

# Working in the Qaspa monorepo

The canonical repository is `qaspa-org/qaspa`. The Rust workspace and its core
paths remain at the root; application services have independent package manifests
and lockfiles under `services/`. This restoration preserves development source
and historical documentation. It does not qualify these snapshots for mainnet.

## Source mapping

| Former local path | Monorepo path |
| --- | --- |
| `repos/qaspa-explorer-ng` | `services/explorer` |
| `repos/qaspa-rest-api` | `services/api` |
| `repos/qaspa-db-filler` | `services/indexer` |
| `repos/qaspa-socket-server` | `services/socket` |
| `repos/qaspa-pool` | `services/pool` |
| `repos/faucet` | `services/faucet` |
| `repos/e2e-tests` | `services/e2e-tests` |
| `repos/scripts` | `services/scripts` |
| `repos/docker-compose.yml` | `services/docker-compose.yml` |

Services remain two directory levels below the root. Faucet core path dependencies
and the pool's `../../wasm/nodejs/kaspa` dependency use that layout. There is no
single package-manager install command for the entire repository.

## Local development

For Rust core platform prerequisites and build commands, use the
[root README](../README.md#installation). Run core Cargo commands at the root.

Explorer (Node.js 22):

```sh
cd services/explorer
npm ci
npm test
npm run typecheck
npm run build
npm run dev
```

REST API (Go version declared in `services/api/go.mod`):

```sh
cd services/api
make test-unit
make test-e2e  # requires Docker; Testcontainers PostgreSQL
make build
```

`make test-unit` uses short mode and skips database-backed integration tests.
`make test-e2e` runs tests whose names end in `_E2E` or `_Integration`: four
Testcontainers-backed block-handler E2E cases, block-repository integration
cases, and the network-info PostgreSQL E2E case. It exercises handler/use-case/
repository and database layers where covered, but does not launch `cmd/api` or
Kaspad and does not yet qualify transaction/address/stealth handlers or a live
node-to-API flow. Configure the component's environment before starting the API
against a local database/node.

Indexer parser tests (Python 3.11, in an isolated virtual environment):

```sh
cd services/indexer
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt pytest
python -m pytest tests
```

The socket server uses its own `Pipfile`/`Pipfile.lock`. Review the component
Dockerfiles and shared Compose configuration for runtime dependencies. From the
repository root, inspect the development stack before starting it:

```sh
docker compose -f services/docker-compose.yml config --quiet
# Starts local development infrastructure and persistent volumes:
docker compose -f services/docker-compose.yml up --build
```

Pool installation first requires the local Node WASM SDK. With the core WASM
prerequisites installed, run `(cd wasm && bash build-node)` from the root, then
`npm ci` in `services/pool`. The pool has separate unit and live-devnet test
commands; its default test command also discovers E2E tests. Use
`npm test -- test/unit` for the unit subset. See the pool README for database,
Redis, Prisma generation, mining, and payment-processor configuration.

Faucet is an independent Rust workspace. Run `cargo test --lib` from
`services/faucet` for unit tests; Docker-backed integration tests have additional
requirements documented in its README. Placeholder key derivation remains a
production blocker even if tests pass. Do not fund these development snapshots
with real assets.

Full explorer E2E tests live in `services/e2e-tests/explorer`. Read its README and
Makefile, provision the dedicated local testnet, then use `make install` and
`make test`. These tests require a running node/controller, database, indexer,
and API. Cleanup targets can remove test volumes. Historical component docs may
retain old standalone repository links and release claims; this guide describes
the restored layout and its current qualification limits.

## CI boundaries

| Workflow | Coverage | Limits |
| --- | --- | --- |
| Core `Tests` | Existing core checks, tests, lints, WASM and release builds | Skips changes confined to `services/**` and this guide; core changes keep all existing jobs |
| Services explorer | Unit tests, typecheck and application build | Browser smoke is covered by the separate devnet E2E workflow; deeper UI transaction flows remain unqualified |
| Services API | Short race-enabled unit tests, Testcontainers-backed handler → use case → repository → PostgreSQL E2E, and binary build | Does not start the API process or connect to Kaspad; not node-to-Explorer E2E |
| Services Python | Indexer parser tests; Socket.IO room join/leave behavioral tests plus syntax compilation | Does not yet exercise a live Kaspad notification stream or full Socket.IO client/server reconnect behavior |
| Services faucet (manual) | Rust library unit tests | Not automatic; integration and payout readiness unqualified |
| Services pool (manual) | Local SDK build, pool build, unit tests | Not automatic; known target formula failures are not suppressed; no live mining/payment E2E |

Core and automatic service workflows run for pull requests targeting `master` and for pushes to `master`; they no longer duplicate the same expensive jobs on every feature-branch push and its open PR. The service workflows have read-only repository permissions and do not deploy.
Nested component `.github/workflows/` files are preserved historical source;
GitHub only executes workflows under the repository-root `.github/workflows/`.
A dedicated `Services Explorer Full-Stack E2E` workflow now starts the local
devnet and miners when the harness, Explorer frontend, API, indexer, socket or
relevant node/testnet paths change; it runs the pytest harness across indexer →
PostgreSQL → REST API, then runs Playwright browser smoke tests against the live API. Startup waits for healthy seed/peer nodes and the controller, creates three miner agents and verifies their containers are running; pytest then requires fresh block-count and DAA progress rather than accepting a stale indexed database. This is separate from the API's Testcontainers handler-level tests. It does not yet exercise full block/transaction/address workflows in the browser, PQ invoice creation/receipt/spend, coinbase maturity, or multi-node reorg recovery. Passing these workflows is not mainnet release qualification.

## Source preservation and provenance

The restored baseline is intentionally a single import checkpoint: splitting the
interdependent, previously ignored sources would leave incomplete snapshots.
Explorer, indexer and socket upstream Git histories are retained in self-contained
[Git bundles](source-history/README.md), with exact original commit identities. Their component licenses and notices remain in place; the indexer is
GPL-3.0 and the socket server is MIT. The root ISC license does not relicense
third-party components. No license grant is inferred where an upstream component
does not provide one.

Local `.env` files, build/dependency caches and compiled API binaries are excluded
from publication. Recovery copies retain the original Git metadata, local-only
branches and all nine stash entries outside this public repository. Four old Cursor
worktree registrations refer to missing directories; they were preserved, not pruned.

The pool Flutter dashboard still references an external local `dio_http_client`
package. Its source is preserved, but that frontend is not yet reproducible from
this checkout and is excluded from the restored CI guarantees.

Socket dependency hashes are exported from its existing Pipfile.lock to
requirements.txt; update both together (`pipenv requirements --hash`). Faucet
container contexts include the repository root so local core crates remain visible.


## PQ privacy protocol contract

Genesis v1's proposed receiver-unlinkability design is documented in
[PQ one-time receive invoice specification](plans/PQ_STEALTH_RECEIVE_V1.md).
The proposed compact output uses address version `PubKeyMLDSAHash` and the
37-byte ScriptPublicKey version-0 template: existing stack/hash opcodes plus a
new context-aware, chain-bound ML-DSA opcode (candidate name
`OP_CHECKSIGMLDSA_QASPA_V1`). Rust consensus,
CLI, Explorer, REST API, indexer, socket, pool and faucet must share the exact
address version, script bytes, key-hash semantics, suite ID, invoice lifecycle
and reorg behavior. Existing secp256k1 ECDH/Schnorr stealth is legacy/classical
and is not PQ-safe.

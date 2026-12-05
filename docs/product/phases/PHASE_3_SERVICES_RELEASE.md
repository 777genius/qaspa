# Phase 3 — Service Consistency, Demonstration and Release Qualification

**Status:** Detailed implementation/qualification plan; no runtime PASS or public launch is implied.

**Release:** Stage B explorer/operator path, designed so the first Stage A needs no new on-chain parser, forced reindex or mandatory node/miner upgrade.

**Parent:** [Product plan](../QASPA_MVP.md). Dependencies: [Phase 0](PHASE_0_PROTOCOL_FREEZE.md), [Phase 1](PHASE_1_PQ_WALLET.md), [Phase 2](PHASE_2_MINING_NETWORK.md), [upgrade compatibility](../UPGRADE_COMPATIBILITY.md), [acceptance](../MVP_ACCEPTANCE.md).

## 1. Result and minimal architecture

The existing node → indexer → PostgreSQL → REST API/Socket.IO → browser path must show the same chain, accepted transactions, balances and UTXOs as the wallet/node. Restore, restart and reorganization must repair that view without duplicate balances or silent history gaps. Release artifacts and operator instructions must reproduce the qualified configuration.

Reuse these existing components. Do not add a new message bus, payment service, invoice registry, blockchain gateway, migration platform or second explorer. The node owns consensus and acceptance; the indexer stores/reconciles it; API/socket/browser expose that result. Services never need invoice private keys, invoice-to-owner mappings or a new public "private transaction" type for Stage A.

For the first A update, a fresh invoice destination is the same B output type. Keep B APIs, indexers, databases and nodes unchanged wherever their existing contracts suffice. A wallet UI update does not justify a chain-wide reindex or database migration. Optional new service features must be justified separately and remain compatible with unchanged B nodes.

## 2. Source evidence and workstream intake

| Evidence snapshot | Confirmed boundary | Required action |
|---|---|---|
| [Service overview at master `66aef64f`](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/services/README.md) | Existing explorer, Go API, Python indexer/socket, pool/faucet and service tests; PR #20 is separate integration work | Consume its qualified implementation instead of duplicating that work; retain product-specific acceptance |
| [Indexer startup](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/services/indexer/main.py) | Resumes a saved `vspc_last_start_hash`; if missing, selects a latest virtual parent | Specify initial completeness/backfill; an empty DB is not automatically a full-genesis index |
| [Virtual-chain processor](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/services/indexer/VirtualChainProcessor.py) | Consumes accepted transaction IDs and removed-chain blocks, updates acceptance and stores a restart cursor | Test acceptance reversals, partial processing, restart and checkpoint durability |
| [Existing E2E Makefile](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/services/e2e-tests/explorer/Makefile) | `seed` only prints a success message; `up` can warn about seed failure and still report readiness | Require actual verified fixtures and dependency readiness before product E2E |
| [PR #20 workflow at `30b16d0`](https://github.com/qaspa-org/qaspa/blob/30b16d0f6f046d64e62fb3314b1798cad66faa85/.github/workflows/services-explorer-e2e.yml) | Exercises the full service path, but its browser profile sets `devnet`, `kaspadev` and `VITE_ENABLE_STEALTH=true` | Add the frozen B chain/output/transparent profile; inherited stealth/devnet results cannot qualify B |
| [Socket startup](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/services/socket/main.py) | Initializes node clients and restarts a block-delivery task | Exercise reconnect, node identity changes, missed events and browser state repair |

The pinned PR #20 branch is not merged implementation merely because it contains workflow/code. Re-read the selected head, dependent PR #18 baseline and exact test results at implementation time. Adopt only changes reconciled with the B contract. Do not overwrite another workstream's branch or treat its service E2E as PQ wallet/reward evidence.

## 3. Release levels and prerequisites

| Level | What it is for | Prerequisites and claim boundary |
|---|---|---|
| Local integration | Build/debug the shared PQ money path and service fixtures | Controlled profiles and test keys; software mining is sufficient. Report component/integration results, not mainnet readiness |
| Demonstration testnet candidate | Reproducible demonstration and external testing of explicitly qualified features | Separate testnet identity, disposable test assets, known limitations, reset policy and reliable claimed paths. Actual publication/hosting is a separate deployment action; no financial or mainnet security claim |
| Stage B public Genesis release | Durable transparent PQ chain with usable wallet, mining and operators | All applicable G0–G5 and G7–G9, including required independent review, physical-ASIC evidence, supply/genesis audit and release authorization |
| Stage A update | Optional invoices on the existing B contract | Phase 4 and same-chain compatibility evidence against released B binaries; additional privacy review; no new consensus behavior in this first update |

Run local development and demo-candidate work while hardware access or mainnet review is outstanding. Do not waive a public-release gate by relabeling a demo result. The owner has accepted the sequence, not a mainnet launch date, a hosting budget or a promise that a small initial hashrate provides mature economic security.

## 4. Work packages

### P3-01 — Freeze the minimal service contracts and consume existing work

**Inputs:** Phase 0 shared protocol/vectors and a selected implementation commit including reconciled PR #20 work.

1. Record the exact node/wallet/bridge/service source commits and which PR #18/#20 changes are consumed. Review the integration diff; do not silently pick a moving branch.
2. Map every current consumer of address strings, script classes, transaction IDs, outpoints, network labels, amounts, scores and accepted-state fields. Existing source surfaces are `rpc/`, `services/indexer/`, `services/api/internal/`, `services/socket/` and `services/explorer/`.
3. Define the smallest shared wire contract and canonical examples in Phase 0's proposed `docs/protocol/PQ_PAYMENT_V1.md` and `testing/fixtures/pq_payment_v1.json`. Every implemented language consumes the same valid/invalid fixtures without needing a new cross-language runtime framework.
4. Verify the final address encoding, length, checksum/version and exact network-binding behavior. Do not assume an inherited Kaspa/Qaspa prefix alias implements the selected codec. The commitment/address layout is a Phase 0 joint decision.
5. Specify integer ranges and wire representation for amounts, DAA/blue scores and counters. Use an exact representation across Rust, Go, Python, SQL and JavaScript; never route money through a floating-point JSON number. Formatting/units belong at display boundaries.
6. Give timestamps an explicit unit/time basis, hashes/outpoints a canonical encoding and pagination/cursors stable ordering semantics. Test large values and round trips, not just small balances.
7. Define observed-in-block, accepted, pending and removed states from authoritative node data. Document the selected confirmation/maturity policy; an explorer label does not redefine consensus.
8. Keep required-field failures explicit. An unsupported class may be displayed as unsupported where legitimate, but never decoded as a classical address or shown as a spendable PQ balance by fallback.

**Completion:** contract mapping, common fixtures and passing serialization/parser/amount checks in every participating component. A services consumer handles future A destinations because it already handles the shared B class.

### P3-02 — Complete indexing and restart-safe acceptance

**Inputs:** P3-01, Phase 2 independent profile and deterministic reward/payment/reorg fixtures.

1. Bind DB metadata to immutable chain identity, genesis, schema version and indexed-history coverage. Refuse to reuse a DB for a different chain without an explicit separate database choice.
2. Define first-start behavior: full history from the supported genesis/archive source for a full explorer, or an explicitly bounded partial index. Expose the completeness boundary and recovery progress; do not advertise missing history as a zero balance.
3. Adapt the existing block, transaction and address mapping path for the canonical B output class. Derive addresses from the frozen codec/commitment contract. Avoid storing independent invoice metadata on public services.
4. Make writes idempotent using existing block/transaction/outpoint keys. Persist acceptance changes and their processed cursor in a recoverable order, ideally within the existing database transaction boundary; do not require a new event platform.
5. Interrupt processing before/after a batch or cursor update, restart and compare with clean replay. Duplicate delivery and partial batches must not duplicate UTXOs, fees or rewards.
6. Apply removed/added accepted-history updates consistently to transaction acceptance, balances, spend state and address views. Preserve original block observations while reversing their accepted monetary effects.
7. Handle unavailable/pruned history or invalid cursors with a documented supported recovery source and explicit readiness state. Preserve usable local data while recovery is planned; do not automatically erase the DB.
8. Run an initial backfill and an incremental restart against the same expected fixture ledger. The ordinary node, indexer and wallet must agree on current funds and the declared completeness range.

**Completion:** clean-backfill, interrupted-restart and reorg results with cursor/coverage metadata and independently queried SQL/node outputs. A latest-tip-only start cannot pass a full-history claim.

### P3-03 — API, Socket.IO and browser agree on actual state

**Inputs:** P3-01/P3-02 and the qualified Phase 1 wallet path.

1. Update existing block/transaction/address endpoints to return the shared PQ class, exact amounts and authoritative acceptance/spend state. Exercise address parsing and long/unknown values at API and UI boundaries.
2. Define a minimal event envelope with chain identity, event/schema version and a usable state/cursor reference. Reuse the existing socket channel; clients can recover through existing API queries rather than requiring a new durable streaming service.
3. Handle duplicated/out-of-order events, a browser reconnect and missed reorg notifications. Refresh the affected authoritative view instead of blindly adding/subtracting balances from events.
4. Derive displayed pending/accepted/maturity states from the frozen node/API contract. A block observed by the indexer must not appear as an accepted payment merely because it has a timestamp.
5. Verify `/health` or the existing readiness endpoint checks required database access, application-level node RPC, expected chain identity and usable index progress. A healthy TCP connection or `isSynced` alone does not establish the intended chain or complete index.
6. Make the UI distinguish loading, stale/incomplete history, wrong chain, unsupported format and a verified zero balance. Use transparent Stage B labels and feature configuration; do not enable legacy stealth branding as a substitute for A.
7. Ensure logs, metrics, socket rooms and URLs contain no private keys, backup secrets or invoice-to-owner database. Record public-address query metadata limitations without claiming network privacy.
8. Preserve the same API/output-class behavior for A. Invoice rendering/payment UX can live in the wallet; the explorer must not require public invoice publication or a new "A" chain flag.

**Completion:** API/SQL/node/browser equality for deterministic fixtures, visible new accepted payment, restart/reconnect/reorg recovery and a deliberate required-dependency outage producing an unhealthy/stale state.

### P3-04 — Small, explicit database and API evolution

**Inputs:** actual storage/contract changes found by P3-01–P3-03.

1. List each proposed migration and why existing fields cannot represent the B contract. If the schema already stores the canonical script/hash and exact amounts correctly, reuse it.
2. Prefer additive changes and a single explicit schema-version transition. Existing migration facilities are sufficient; no generic migration orchestrator or parallel legacy/new service stack is required.
3. Test old schema data upgraded to the new reader, partial migration recovery, duplicate migration invocation, and unsupported old-reader behavior. Use the smallest compatibility window needed by the chosen deployment.
4. Back up DB/configuration before a destructive migration. Validate a recovery copy and document whether downgrade is supported; an incompatible old binary must not open and corrupt migrated data.
5. Run only justified incremental backfills with progress/checkpoints. A full reindex requires a concrete semantic reason and an operator cost estimate.
6. For A over unchanged B chain data, the default is no chain-data migration or reindex. Optional off-chain invoice UI/service fields cannot force all node operators to replace their database.

**Completion:** per-change migration matrix, tested restore/restart behavior and an explicit "no migration required" result wherever the format remains compatible. Wallet key/schema migration and covered key batches are Phase 1/4 responsibilities, not a new service-owned key store.

### P3-05 — One reproducible product E2E harness

**Inputs:** Phase 1 money path, Phase 2 local reward/network fixture and P3-01–P3-04.

1. Reuse the existing PR #20 full-stack harness and testnet controller. Replace assumed readiness and echo-only seeding with explicit preparation and verification of actual fixture IDs/state.
2. Pin node/service builds and the B configuration. Set the final immutable identity, address codec/output class and transparent feature scope; inherited `kaspadev`/stealth settings do not qualify B.
3. Start a clean controlled network and services. Mine valid PQ rewards, reach maturity and fund two real PQ wallets; do not substitute the existing classical faucet.
4. Execute receive, spend, multiple-input/change, restart and clean-wallet restore flows. Save exact transaction/outpoint IDs and expected balances for service assertions.
5. Query node state, SQL, REST, socket observations and browser independently for those exact fixtures. Assert both presence and values; an unrelated block or any nonempty transaction list is insufficient.
6. Include history removal/reacceptance, indexer restart, browser reconnect and an additional fresh-index backfill. Compare the resulting accepted ledger, not only screenshots or HTTP status codes.
7. Fail if a required binary, service, fixture, history range or configured transaction scenario is missing. Optional analytics may be reported separately, but cannot make a required payment/reorg scenario skip successfully.
8. Bound readiness/retry deadlines and publish diagnostics on failure. Check the condition rather than sleeping a fixed period and printing success. Cleanup may be best-effort; test assertions may not be warning-only.
9. Produce a compact machine-readable evidence manifest and human summary containing exact SHA, configuration/fixture digests, commands, outcomes and artifact links. Preserve actual failure status even if later cleanup succeeds.

**Completion:** deterministic full money/service path and recovery checks at one integrated commit. Component builds, queued jobs and the existence of a workflow are not this result. Hardware G5 remains a separate linked result.

### P3-06 — Reproducible release bundle and minimal operator configuration

**Inputs:** selected candidate/profile, its concrete protocol/configuration revision and available local integration results. Packaging and demo-candidate preparation proceed without physical hardware. Hardware/review evidence is required when the selected profile claims public B release qualification, as enforced by P3-08 and G5/G9.

1. Build the initial supported node/CLI-wallet/bridge target from the exact candidate with locked dependencies. Record toolchain, build inputs, checksums and provenance. Other platforms and Flutter remain separately scoped.
2. Bundle the immutable network/genesis manifest, component versions, compatible wallet/DB versions, chain-specific configuration and minimal runbook. Include the relevant Phase 0 protocol/vector version.
3. Give operators one documented configuration path and a working default topology. Avoid duplicate per-component settings that can silently disagree; generate or validate repeated identity fields from the same manifest.
4. Require explicit intended network selection at install/connect. Keep development override flags and public-release configuration clearly separate and prevent accidental use of a permissive profile.
5. Document RPC/Stratum exposure, transport/authentication choices for the actual topology, secret locations and least required network access. Do not present raw private keys in example commands or logs.
6. Publish measured CPU/RAM/disk/bandwidth requirements and index growth for the tested configuration. List seed/archive dependencies and their failure behavior. No throughput/hardware promise is inferred from upstream numbers.
7. Verify that a clean machine can install, check identity, sync, use a wallet and recover with only the bundle and runbook. No undocumented local SDK checkout, private dependency or developer environment is allowed in the claimed release path.
8. Preserve the exact released B node artifact and fixture references for unchanged-binary A compatibility checks.

**Completion:** repeatable clean-install record, reproducible artifact manifest and one complete operator runbook. A binary on one developer machine is not a distributable release.

### P3-07 — Demonstration candidate and operational rehearsal

**Inputs:** working local B path and the applicable P3-05/P3-06 evidence. Public demo deployment remains a separate action.

1. Prepare a dedicated demonstration profile with visibly non-production assets and an explicit reset/history-retention policy. Its address/chain identity cannot be confused with a future public-release network.
2. Demonstrate the exact claimed sequence: start/sync → mine test reward → maturity → PQ payment → explorer observation → spend → wallet restore → second spend. Display incomplete qualifications honestly.
3. Exercise operator restart, replacement of a failed node, indexer resume, database restoration, temporarily missing RPC and monitoring alerts using the documented procedure.
4. Measure resource use and estimate the selected deployment's recurring costs from an actual topology. Capacity and spending are not inferred from LOC; obtain a concrete hosting/hardware choice before any paid deployment.
5. Keep internal/demo progress independent of outstanding public-mainnet review/hardware gates. If physical hardware is absent, label the demo mining route accurately.
6. Store the demo transcript, fixture IDs, artifact hashes and remaining qualifications. Demonstration success does not authorize accepting real funds or create a token-conversion promise.

**Completion:** repeatable candidate demonstration plus recovery/monitoring evidence and a concrete remaining-gap list. A testnet reset policy applies to that testnet; it is not the B-to-A migration strategy for a durable released chain.

### P3-08 — Public B release decision and launch runbook

**Inputs:** all applicable G0–G5/G7–G9 results, cryptographic review findings disposition, Phase 2 hardware/supply evidence and reproducible candidate.

1. Assemble the qualification manifest with exact implementation and artifact hashes. Every required scenario is PASS or explicitly unresolved; queued/skipped/warning-only results cannot be promoted into release evidence.
2. Confirm no stale protocol constants, unreconciled opcode allocation, unsupported signer platform or known unresolved finding invalidates the claimed shared PQ contract.
3. Reproduce genesis/supply from the public manifest and document open-participation launch conditions, mining setup and start procedure. Make the same public instructions available without privileged hidden allocation.
4. Record the concrete release date, operational owners, topology, funded capacity and launch authorization when those choices are actually made. The current planning approval is not an instruction to publish a mainnet or spend funds.
5. Distribute artifacts through the project's established trusted release channel with checksums/provenance and the selected authentication/verification mechanism. Test operator verification; do not invent a new distribution PKI merely for this feature.
6. Exercise the incident procedure: pause unsafe wallet operations where necessary, preserve evidence and key material, restore supported service data, and communicate status through the agreed operational route.
7. State rollback limits. A service can revert only when its schema/data contract supports that version. A node binary must not be rolled back across an incompatible consensus activation; this plan's first A does not introduce such an activation.
8. After launch, verify the published artifacts/configuration and actual chain identity. Observe new rewards, PQ spends and explorer/indexer consistency, while keeping production secrets out of diagnostics. Report the scope and duration of observation instead of claiming long-term economic security.

**Completion:** concrete reviewed release package, authorized launch record and post-deployment observation for that exact package. Preparation can finish before public deployment is scheduled; unresolved launch choices do not block unrelated implementation.

### P3-09 — Minimal operational path from B to the first A

**Inputs:** released B artifacts, Phase 4 invoice implementation and [compatibility contract](../UPGRADE_COMPATIBILITY.md).

1. Start from an already populated B network, existing wallets and service DBs. Keep the released B node binary and normal B relay/mining policy unchanged.
2. Update only components that actually implement A's off-chain wallet/invoice behavior. Existing miner/bridge/indexer/API/explorer versions continue where their contracts suffice. There is no mandatory chain flag or network-wide rollout for invoices.
3. Execute the ordinary wallet update and supported automatic local schema migration, preserving original keys and recoverable data. Phase 1/4 own pre-backed key batches and backup coverage; services do not introduce a second key-backup workflow.
4. Show that users retain existing accounts, receive addresses, balances and spending access. They do not transfer every coin, import a replacement seed, use a bridge or create an invoice just to keep using ordinary payments.
5. Receive/spend A payments while unchanged B nodes relay and mine them. Restore an old B backup into A software for old funds, and a current covered backup for newly issued A keys.
6. Verify unchanged indexer/API/socket/browser handling of those transactions and no unnecessary full reindex. If an optional service update is justified, apply only its tested additive migration and preserve older compatible clients.
7. Exercise interrupted wallet update/restart and the documented supported recovery path. Unsupported downgrades are detected before modifying the migrated wallet.
8. Publish a short upgrade note: supported prior version, automatic migration behavior, backup coverage, retained transparent history and optional invoice use. Routine users should not manage node activation heights or implementation details to enable this wallet feature.

**Completion:** same-chain, existing-funds and unchanged-node compatibility evidence plus a concise user/operator upgrade path. If a proposed feature requires new consensus or relay rules, defer it from the first A release and plan it separately instead of adding hidden upgrade steps.

## 5. Required fixture matrix

| Fixture | Cross-component equality to establish |
|---|---|
| Valid ordinary PQ receive and change | Canonical destination/script, exact value, accepted status and outpoint |
| Mature and immature PQ rewards | Accepted reward ledger and consensus-defined spendability |
| Pending, accepted, removed and reaccepted transaction | Correct reversible monetary state in node, SQL, API and UI |
| Large integer and address/version boundaries | Lossless values, valid codec round trips and explicit rejection/unsupported state |
| Interrupted index batch and restart | No duplicated balance or silently skipped history |
| Empty DB plus explicit backfill | Declared history coverage and authoritative current funds |
| Node/DB missing or wrong chain | Unhealthy/read-only unavailable state, not success or a false zero balance |
| Socket disconnect and missed reorg | Recovered state from authoritative API queries |
| Restored wallet and historical UTXOs | Actual PQ spend and matching explorer state |
| A payment on unchanged B stack | Same output/relay semantics, no forced reindex or replacement asset |

Use fixture IDs generated by the real controlled node/wallet path. Parser fixtures and unit tests supplement these observations. Run only concrete remaining qualification/release gates; do not create repeated CI reruns merely because a job is queued.

## 6. Estimates, decisions and ownership

The following subjective ranges cover incremental service/release work, handwritten tests and configuration. They exclude Phase 1 wallet/crypto work, Phase 2 mining/network tests and already completed PR #20 implementation. Resolve reuse before totaling estimates.

| Work group | Incremental LOC | Complexity /10 | Expected reliability after qualification /10 | Estimate confidence /10 |
|---|---:|---:|---:|---:|
| Shared output/address/amount contracts across services | 350–800 | 7 | 9 | 5 |
| Index completeness, restart/reorg and minimal migration work | 400–900 | 8 | 9 | 4 |
| API/socket/browser consistency and readiness | 300–650 | 7 | 9 | 5 |
| Product fixtures, release/recovery harness and manifests | 400–900 | 7 | 9 | 5 |
| **Phase-specific envelope** | **1,450–3,250** | **8** | **9** | **5** |

The service owner closes P3-01–P3-05; the release/operator owner assembles P3-06–P3-08; the wallet owner drives P3-09 with service regression support. These are responsibility labels, not new teams/services. Exact infrastructure cost, initial physical device, deployment date and security-review capacity are not derived from this LOC estimate.

Remaining concrete choices are the supported first platform/topology, exact final contract fields, archive/history coverage and service rollout compatibility. Resolve implementation details using the accepted architecture and measured evidence; revisit the owner only for a materially changed product/consensus claim, concrete spending or public-launch decision. Do not reopen the accepted B-first sequence or require invoice privacy before B.

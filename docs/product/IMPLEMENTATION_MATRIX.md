# Qaspa MVP — Implementation and Evidence Matrix

**Status snapshot:** 5 December 2026.  
**Parent:** [QASPA_MVP.md](QASPA_MVP.md)

This matrix distinguishes default-branch implementation, draft proposals and unverified runtime behavior. The accepted sequence is Stage B (transparent PQ Genesis v1), then Stage A (optional invoice receiver unlinkability). Release scope does not change implementation status: deferred A work is not complete, and the shared compact PQ foundation remains required for B. Recheck live PR heads/checks before using this snapshot as a current CI report.

| Requirement | Release scope | Current source evidence | Status | What remains to qualify |
|---|---|---|---|---|
| Rust BlockDAG/PoW foundation | B; preserve/requalify in A | Rusty Kaspa core, GHOSTDAG, P2P, storage and RPC in repository root | Implemented | Independent Qaspa network/genesis configuration |
| ML-DSA primitives | B; preserve/requalify in A | `crypto/mldsa` key/sign/verify support | Implemented | Freeze production suite, approved RNG profile, context and key lifecycle |
| Direct ML-DSA script/address path | Existing legacy path; classify/disable or explicitly qualify for B | `crypto/addresses`, `crypto/txscript`, direct ML-DSA P2PK tests | Partial | Prevent bypass of the final chain/context-bound PQ contract; a second legacy payment format is not required for B |
| ML-DSA master/delegation | Existing legacy path; classify/disable or explicitly qualify for B | Wallet master accounts, delegation and airgap workflows | Partial | Does not equal ordinary PQ UTXO signing; exclude classical delegation from PQ spending claims and prevent bypass of the final contract |
| Stage A one-time PQ invoice | A | PR #19 Draft; proposal and legacy VM PoC | Draft proposal | Reuse qualified B output/signing/relay; add invoice issue/discovery/reuse lifecycle, encrypted journal, independent privacy review and B-to-A upgrade evidence |
| PQ key-hash output | B; preserve/requalify in A | PR #19 proposal; test-only 37-byte script PoC currently classified NonStandard | Draft proposal | Shared B payment/reward class, canonical serialization, address round-trip and production validation; do not defer with invoice UX |
| PQ mempool policy | B; preserve/requalify in A | Current standard whole signature-script cap 2,500 bytes; proposed compact PQ witness ~3,739 bytes | Missing | Class-aware policy and exact positive/negative boundary tests; no global weakening |
| PQ fee/mass/dust | B; preserve/requalify in A | Existing generic wallet estimates assume classical signature/input sizes; PR #19 includes mass regression only | Partial | Actual PQ script-class-aware wallet and node calculations, sigop CPU benchmark |
| PQ wallet send/receive | B; preserve/requalify in A | Existing wallet and ML-DSA master features; normal signer path is not the final chain-bound PQ payment signer | Missing | Create, send, change, receive, rescan, send-all, durable encrypted keys, backup/restore and error handling |
| Invoice backup/restore | A | Existing wallet storage/backup foundations; PR #19 recommends encrypted per-invoice journal | Missing | Atomic persist-before-export, backup, rollback, corruption and clean restore E2E |
| Independent chain identity | B; preserve/requalify in A | Existing Kaspa NetworkId/genesis/seed inheritance documented in current audit | Missing | Explicit immutable Qaspa identity, genesis hash, replay domain and cross-service validation |
| PQ coinbase/reward spend | B; preserve/requalify in A | Existing mining/coinbase infrastructure; direct ML-DSA output has size constraints | Missing | Compact enforceably-PQ coinbase, maturity, spend and emission tests |
| kHeavyHash/Stratum | B; preserve/requalify in A | Existing bridge and supported miner-family code | Partial | Qaspa network/payout adapter and named physical ASIC accepted-block proof |
| Explorer/API/indexer/socket | B; preserve/requalify in A | Sources restored in PR #17; API/service work proposed in PR #20 | Partial | Exact-HEAD CI and live node/indexer/DB/API/socket/browser agreement through restart/reorg |
| Pool | P1; not required for B | Source restored under `services/pool`; generic Kaspa network IDs/address prefixes and classical signer noted in PR #20 audit | Partial | Immutable chain check, PQ payouts, idempotent accounting and live mining/payment E2E; invoice batches depend on A |
| Faucet | Only if used; not required for B | Source restored under `services/faucet`; placeholder derivation/classical signer noted in service README/audit | Unverified | Do not use as PQ funding path until key derivation and signer are real and reviewed |
| Flutter wallet | P1; not required for B | Existing UI source; native/web bridges historically contain unimplemented methods | Partial | Real Rust bridge, PQ wallet flows and one-platform acceptance |
| Release/fair launch | B; preserve/requalify in A | Local testnet scripts and service deployment source | Missing | Reproducible artifacts, fresh genesis, supply audit, ASIC rehearsal, runbook and monitoring |
| B-to-A compatibility | Shared contract in B; upgrade evidence before A | Product requirement recorded in this plan; no populated-network upgrade evidence supplied | Unverified | Preserve genesis/history/B UTXOs and B backup recovery; qualify new invoice-key backup and wallet migration; prove wallet-only compatibility or explicit coordinated activation |

## PR responsibility boundaries

| PR | Role | What it does not prove |
|---|---|---|
| [#18](https://github.com/qaspa-org/qaspa/pull/18) | Separate agent's upstream migration ledger and synchronization | Product MVP or PQ payment readiness |
| [#19](https://github.com/qaspa-org/qaspa/pull/19) | Shared compact PQ foundation candidate and later A invoice design/PoC; reconcile inherited Genesis scope | Production consensus, mempool relay, wallet signer/recovery, B-to-A compatibility or full payment E2E |
| [#20](https://github.com/qaspa-org/qaspa/pull/20) | Separate agent's API security, service/readiness and integration harness work | PQ money lifecycle, independent Genesis or PQ mining reward spend |
| [#21](https://github.com/qaspa-org/qaspa/pull/21) | Merged README/vision presentation | A detailed execution plan or release qualification |

## Evidence update protocol

When a workstream changes, update its row with:
- release applicability (B, A or optional P1), without treating deferred work as PASS;
- exact default-branch commit or PR head SHA;
- exact source paths and behavior;
- test/workflow run URL and exact tested SHA;
- PASS/FAIL/queued/skipped distinction;
- known exclusions and next acceptance gate.

Do not change a row to Implemented solely because a PR description says a feature exists. Do not mark E2E PASS from unit, build, VM-only or service-only evidence.


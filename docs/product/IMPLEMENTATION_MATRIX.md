# Qaspa MVP — Implementation and Evidence Matrix

**Status snapshot:** 5 December 2026.  
**Parent:** [QASPA_MVP.md](QASPA_MVP.md)

This matrix deliberately distinguishes default-branch implementation, draft proposals and unverified runtime behavior. Recheck live PR heads/checks before using it as a current CI report.

| Requirement | Current source evidence | Status | What remains to qualify |
|---|---|---|---|
| Rust BlockDAG/PoW foundation | Rusty Kaspa core, GHOSTDAG, P2P, storage and RPC in repository root | Implemented foundation | Independent Qaspa network/genesis configuration |
| ML-DSA primitives | `crypto/mldsa` key/sign/verify support | Implemented primitive | Freeze production suite, approved RNG profile, context and key lifecycle |
| Direct ML-DSA script/address path | `crypto/addresses`, `crypto/txscript`, direct ML-DSA P2PK tests | Partial | Full wallet transaction signer, default policy, network and recovery path |
| ML-DSA master/delegation | Wallet master accounts, delegation and airgap workflows | Partial for MVP | Does not equal ordinary PQ UTXO signing; classical stealth/delegation paths must not be presented as PQ-safe |
| Genesis v1 one-time PQ invoice | PR #19 Draft; proposal and legacy VM PoC | Draft proposal | New context/chain-bound opcode, address class, wallet signer, mempool, relay, spend and independent review |
| PQ key-hash output | PR #19 proposal; test-only 37-byte script PoC currently classified NonStandard | Draft proposal | Consensus class, canonical serialization, address round-trip and production validation |
| PQ mempool policy | Current standard whole signature-script cap 2,500 bytes; proposed invoice witness ~3,739 bytes | Missing for proposed invoice | Class-aware policy and exact positive/negative boundary tests; no global weakening |
| PQ fee/mass/dust | Existing generic wallet estimates assume classical signature/input sizes; PR #19 includes mass regression only | Partial | Actual PQ script-class-aware wallet and node calculations, sigop CPU benchmark |
| PQ wallet send/receive | Existing wallet and ML-DSA master features; normal signer path is not the proposed invoice signer | Missing for Genesis v1 | Create, send, change, receive, rescan, send-all, error handling |
| Invoice backup/restore | Existing wallet storage/backup foundations; PR #19 recommends encrypted per-invoice journal | Missing for invoice lifecycle | Atomic persist-before-export, backup, rollback, corruption and clean restore E2E |
| Independent chain identity | Existing Kaspa NetworkId/genesis/seed inheritance documented in current audit | Missing | Explicit immutable Qaspa identity, genesis hash, replay domain and cross-service validation |
| PQ coinbase/reward spend | Existing mining/coinbase infrastructure; direct ML-DSA output has size constraints | Missing for PQ reward lifecycle | Compact enforceably-PQ coinbase, maturity, spend and emission tests |
| kHeavyHash/Stratum | Existing bridge and supported miner-family code | Partial | Qaspa network/payout adapter and named physical ASIC accepted-block proof |
| Explorer/API/indexer/socket | Sources restored in PR #17; API/service work proposed in PR #20 | Partial / unverified | Exact-HEAD CI and live node/indexer/DB/API/socket/browser agreement through restart/reorg |
| Pool | Source restored under `services/pool`; generic Kaspa network IDs/address prefixes and classical signer noted in PR #20 audit | Partial | Immutable chain check, PQ invoice payouts, idempotent accounting and live mining/payment E2E |
| Faucet | Source restored under `services/faucet`; placeholder derivation/classical signer noted in service README/audit | Unverified / not production-ready | Do not use as PQ funding path until key derivation and signer are real and reviewed |
| Flutter wallet | Existing UI source; native/web bridges historically contain unimplemented methods | Partial UI only | Real Rust bridge, PQ wallet flows and one-platform acceptance |
| Release/fair launch | Local testnet scripts and service deployment source | Missing qualification | Reproducible artifacts, fresh genesis, supply audit, ASIC rehearsal, runbook and monitoring |

## PR responsibility boundaries

| PR | Role | What it does not prove |
|---|---|---|
| [#18](https://github.com/qaspa-org/qaspa/pull/18) | Separate agent's upstream migration ledger and synchronization | Product MVP or PQ payment readiness |
| [#19](https://github.com/qaspa-org/qaspa/pull/19) | Draft Genesis v1 invoice specification and test-only PoC | Production consensus, mempool relay, wallet signer/recovery or full payment E2E |
| [#20](https://github.com/qaspa-org/qaspa/pull/20) | Separate agent's API security, service/readiness and integration harness work | PQ money lifecycle, independent Genesis or PQ mining reward spend |
| [#21](https://github.com/qaspa-org/qaspa/pull/21) | Merged README/vision presentation | A detailed execution plan or release qualification |

## Evidence update protocol

When a workstream changes, update its row with:
- exact default-branch commit or PR head SHA;
- exact source paths and behavior;
- test/workflow run URL and exact tested SHA;
- PASS/FAIL/queued/skipped distinction;
- known exclusions and next acceptance gate.

Do not change a row to Implemented solely because a PR description says a feature exists. Do not mark E2E PASS from unit, build, VM-only or service-only evidence.

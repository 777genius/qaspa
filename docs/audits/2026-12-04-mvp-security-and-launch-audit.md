# Qaspa MVP: технический аудит и план запуска (2026-12-04)

> Статус документа: рабочий аудит исходников, не security certification и не заявление о готовности mainnet.
> Проверенный базовый ref: `master` / `e671e73775ea1a82fd066b29a162589edf77770a` (последний push 2026-04-10).
> Цель: минимальный самостоятельный PoW mainnet с обязательной постквантовой защитой всех spendable funds, CLI-кошельком, без премайна и без многомесячного публичного тестнета. Нельзя сокращать проверки критичного денежного пути.

## 1. Executive summary

**Рекомендация: не запускать mainnet на текущем HEAD.** Основа значительная и не требует переписывания с нуля, но сейчас репозиторий — развитый форк Kaspa с PQ/stealth-экспериментами и devnet tooling, а не проверенный автономный mainnet.

Оценка состояния на момент аудита:
- Архитектурная база Rust/Kaspa: сильная; повторно использовать.
- PQ primitive: выбран правильный современный стандартизованный класс (ML-DSA / FIPS 204), но его интеграция в coinbase + весь кошелёк + консенсусный денежный путь не доказана.
- Приватность: есть stealth primitives и wallet integration, но stealth spend использует secp256k1/Schnorr. Поэтому приватность и PQ-spend сейчас не образуют единую PQ-safe схему.
- Майнинг: Stratum Bridge и тестовый miner agent присутствуют; совместимость реальных Kaspa ASIC с Qaspa mainnet пока не подтверждена.
- Explorer: в основном репозитории есть подробная спецификация, но не найдена собранная Qaspa explorer implementation или отдельный публичный Qaspa explorer repo.
- Testnet: имеются Docker Compose стенд и E2E-заготовки. Однако один скрипт `tests/network_e2e.sh` прямо сообщает, что ML-DSA transaction testing не реализовано и фактически проверяет RPC/процессы, а не добычу и перевод.
- Публичный релиз: Releases API вернул пустой список. Это не проблема само по себе, но нет опубликованного воспроизводимого mainnet release.

**MVP principle:** один надёжный способ получать, хранить и тратить монеты с ML-DSA; одна проверенная сеть; один поддерживаемый способ майнинга; минимальный explorer; fair launch. Отложить stealth/privacy, delegations, master-account governance UI, Flutter, pool payout accounting, rich analytics и прочее до тех пор, пока они не нужны для базового безопасного запуска.

## 2. Repository discovery: wallet, explorer, miner, pool

### 2.1 Main repository

- [777genius/qaspa](https://github.com/777genius/qaspa)
- Default branch: `master`
- HEAD: `e671e73775ea1a82fd066b29a162589edf77770a`
- Fork parent: `kaspanet/rusty-kaspa`
- Repo metadata: updated/pushed 2026-04-10; size 67,983 KB.
- Branches include historical Claude branch, merge branch and Kaspa upstream sync branches through 2026-02-14. No protected default branch at audit time.
- No GitHub Releases were found.

### 2.2 CLI wallet exists — use it, do not build a UI

The tree includes `wallet/native`, `wallet/core`, `wallet/keys`, `wallet/wasm`, and `wallet/flutter`. `wallet/README.md` documents a native interactive shell via `cd wallet/native && cargo run`, with mnemonic-based local wallet creation. That is a usable starting interface, but its own README still describes basic operations as development instructions and the documented flow is Kaspa-style BIP32. Presence of `mldsa_master.rs` and `stealth.rs` account variants does not prove that the default CLI can receive a mining reward and spend it with ML-DSA. MVP should expose a deliberately small set of CLI commands and default to PQ-safe addresses; no Flutter work.

### 2.3 Explorer: found the plan, not a finished Qaspa explorer

The repo contains `docs/explorer/00_scope_and_nongoals.md` through `10_security_privacy.md`. They describe an intended stack:
- frontend fork: `lAmeR1/kaspa-explorer-ng`
- indexer: `lAmeR1/kaspa-db-filler`
- realtime: `lAmeR1/kaspa-socket-server`
- new Go REST API: `qaspa-rest-api`

The documents explicitly describe setup commands as steps to create/clone those repositories, and the checklist is unchecked. The GitHub repository search did not find a public `777genius/qaspa-explorer-ng`, `qaspa-rest-api`, `qaspa-db-filler`, or `qaspa-socket-server`. `repos/` is absent from the GitHub tree (likely intended as local/ignored workspace). The upstream repositories are:
- [lAmeR1/kaspa-explorer-ng](https://github.com/lAmeR1/kaspa-explorer-ng)
- [lAmeR1/kaspa-db-filler](https://github.com/lAmeR1/kaspa-db-filler) — GPL-3.0, review license obligations before copying/forking.
- [lAmeR1/kaspa-socket-server](https://github.com/lAmeR1/kaspa-socket-server) — MIT.

Important: do not claim the Qaspa explorer is implemented. For MVP start with a minimal read-only explorer that queries a Qaspa node/RPC and indexes only what is necessary. Do not implement stealth recipient tracing. Re-evaluate the proposed DB/indexer only after license and data-model review. A simple public block/transaction view is sufficient initially; address history can follow if it requires complex indexing.

### 2.4 Mining software / pool

Found:
- `bridge/` — Kaspa Stratum Bridge source and docs. Docs state support for IceRiver, Bitmain/Antminer/GodMiner, BzMiner and Goldshell protocol variants. This is the most promising route to reuse Kaspa-compatible Stratum clients.
- `testnet/miner_agent/` — Rust devnet miner agent with solo gRPC mining and Stratum modes; this is test tooling, not evidence of a production pool.
- `testnet/controller/` — local Docker orchestration/monitoring.
- `testnet/compose/docker-compose.devnet.yml` — seed + two peers, optional tx generator/controller/miner profiles, plus unused-looking pool DB volumes. No complete production pool service/payout accounting was established by this audit.
- No public `qaspa-pool` repository found.

**Distinguish three things:** (1) ASIC/desktop miner speaks Stratum to a bridge, (2) bridge forwards valid work/block to Qaspa node, (3) a pool accounts shares and pays many miners. The repository has evidence for bridge code and a dev miner; it does not prove a live pool with reliable multi-user payout accounting. A solo Stratum bridge can support first launch but does not give pooled miners proportional payouts.

### 2.5 Critical E2E false confidence

`tests/network_e2e.sh` header says it tests ML-DSA transactions, but the body says:
- Phase 3 only tests RPC calls;
- it explicitly says actual ML-DSA wallet integration is still required;
- mining/block propagation sections are TODO/commentary;
- final PASS checks node process alive and zero log lines matching error/panic/fatal, not successful block propagation or a payment.
This is a **smoke test**, not transaction E2E. Do not cite its PASS as proof of functioning payment flow.

`docs/NETWORK_TESTING.md` describes richer scenarios, but documentation and sample output are not proof those scenarios pass on current HEAD. The separate ignored Rust E2E test needs direct execution and review; its RPC helpers should assert semantic results, not merely HTTP success.

The last retrieved ML-DSA workflow run on 2026-06-10 had unit/integration/Docker jobs successful, but the wallet core fuzz job failed in `wallet_mldsa_master_state`; summary job failed. Logs endpoint returned 410, so exact crash cause remains unknown. This must be rerun on current dependency/toolchain before launch. Historical success is not current release qualification.



### 2.6 Important: test miner Stratum client is not production-ready

A closer read of `testnet/miner_agent/src/stratum.rs` shows that its Stratum client is explicitly test-oriented:
- `difficulty_to_target` uses `Uint256::MAX / difficulty` and comments that production should use the standard target formula.
- It submits shares to a Stratum endpoint; this does not prove the bridge/pool validates shares and creates accepted Qaspa blocks correctly.
- The mining loop searches sequentially and does not actually use the configured `THREADS` value in this Stratum path.
- The client has only a simple line-oriented JSON-RPC exchange and needs protocol compatibility tests for job changes, extranonce handling, reconnects, rejected shares and stale work.

Therefore `testnet/miner_agent` is a useful dev/test harness, **not a production Kaspa ASIC miner or pool implementation**. The production candidate remains the upstream-derived Stratum Bridge; qualify that separately with real hardware and Qaspa payout scripts. Do not point external miners at the test miner-agent endpoint or market it as the production miner.

## 3. Cryptography and quantum resistance

### 3.1 ML-DSA is a good primitive choice, not a complete security guarantee

The code uses ML-DSA, NIST FIPS 204 standardized, and the test documentation refers to Level 2 / ML-DSA-44. This is a defensible performance-oriented choice. It is not an invented or obsolete quantum algorithm.

Raw sizes (RFC 9881 / FIPS 204):
| Parameter set | NIST category | Public key | Signature |
|---|---:|---:|---:|
| ML-DSA-44 | 2 | 1,312 B | 2,420 B |
| ML-DSA-65 | 3 | 1,952 B | 3,309 B |
| ML-DSA-87 | 5 | 2,592 B | 4,627 B |

ML-DSA-65 signatures are ~37% larger than ML-DSA-44; public keys ~49% larger. ETSI 2026 guidance describes ML-DSA-65 as generally appropriate for most applications and ML-DSA-44 where smaller keys/signatures are needed. Decision should be explicit:
- ML-DSA-44: reasonable lean MVP if measured block mass/throughput remains acceptable and category-2 risk profile is accepted.
- ML-DSA-65: stronger conservative default for a high-value public money system, at extra bandwidth/storage/mass.
Do not market either as “unbreakable”; state FIPS 204 algorithm, parameter set, security category, implementation version and audit status.

### 3.2 Mandatory PQ coverage must be end-to-end

A PQ wallet alone does not make a coin quantum-resistant. Verify every way to control or spend funds:
- coinbase/mining reward output script;
- ordinary receive addresses and all address versions;
- transaction signature validation in consensus and script engine;
- change outputs and multi-input transaction construction;
- wallet restore/import, watch-only and hardware/offline signing if supported;
- delegation/rotation/recovery paths;
- stealth outputs and stealth spend path;
- any legacy Schnorr/ECDSA fallback or mixed-signature path.

At current HEAD the stealth crate explicitly documents secp256k1 ECDH, and the stealth signer imports secp256k1 `calc_schnorr_signature_hash` and signs with Schnorr. The crate README's claim that hiding a public key until spend provides quantum security is not sufficient for spend security: once a stealth UTXO is spent, the Schnorr public key is revealed and the spend remains quantum-vulnerable. Thus **stealth payments are not PQ-safe today**. For the MVP either disable stealth outputs/spending completely or implement and independently review a PQ-safe stealth construction; disabling is the smaller and safer scope.

The repo's prior plan mentions compact commitment / anchor concepts for avoiding huge direct ML-DSA keys in output scripts. This is promising but must be proven in consensus. Do not accept a master-anchor or delegation indirection unless consensus validation can bind the exact spend authority, reject revoked/rotated masters correctly, and remain deterministic across all nodes.

### 3.3 ML-DSA-44 vs 65 recommendation

For a chain intended to attract high-value users due to quantum resistance, I lean toward evaluating ML-DSA-65 as default before freezing genesis. ML-DSA-44 remains a valid MVP option if benchmarks show material throughput/mass gains and the project openly chooses NIST category 2. This is a protocol choice that must be frozen before mainnet; do not change signature scheme/parameters casually after launch.

### 3.4 Performance and transaction size

Transactions will not be as small as Kaspa Schnorr transactions. A 2,420-byte signature alone is ~38x a 64-byte Schnorr signature, before public-key/script and transaction overhead. This does **not** mean confirmation is 38x slower: BlockDAG ordering/propagation and signature verification throughput are separate. But larger transactions increase bandwidth, storage, mempool/block mass, fee and validation CPU. Need benchmark:
- 1/10/100/1000 PQ transactions per block;
- 1, 2, 10 input transactions;
- block propagation p50/p95 across 5 nodes;
- signature verify throughput and CPU saturation;
- mempool memory and reorg/parallel validation;
- fee/mass correctness and DoS bounds.
Do not claim “fast and lightweight” without these measurements. The chain may still confirm quickly, but each transaction is heavier than native Kaspa Schnorr.

### 3.5 Algorithm review / implementation assurance

The primitive choice is good; the project-specific integration is the critical risk. Require:
- upstream, version-pinned and audited ML-DSA implementation (no homegrown arithmetic);
- known-answer tests from FIPS 204 vectors;
- deterministic serialization/domain separation;
- malformed key/signature fuzzing and boundary tests;
- constant-time / side-channel review for signing implementation;
- seed backup/restore and zeroization review;
- consensus cross-implementation vectors;
- no fallback to Schnorr for funds advertised as PQ protected.
No formal third-party cryptographic audit was located. AI review is useful but does not replace independent cryptographic review.

## 4. Privacy: what is implemented vs what is promised

The stealth design is a recognizable one-time-address pattern:
- sender creates ephemeral secp256k1 key;
- ECDH with recipient scan key;
- derives view tag and blinding factor;
- creates one-time destination;
- recipient scans outputs and derives spending key.

This gives **recipient unlinkability at the address/output layer** when implemented correctly, but is not full transaction privacy. Public observers can still see transaction graph, amounts, timing, inputs, change patterns, network metadata and potentially link activity heuristically. View tags are a scan optimization, not a privacy guarantee by themselves.

Known issues/limitations:
- secp256k1 ECDH is quantum-vulnerable; future quantum adversary can retrospectively correlate scan-key-based announcements if the relevant public material is exposed.
- stealth spend signer is Schnorr; spend is not PQ-safe.
- public explorer docs correctly say stealth address balance/history should not be exposed without scan key. Keep that rule.
- view tag filter can reduce scanning work, but collisions and full ownership verification must be handled correctly.
- metadata/amount privacy is not provided by one-time outputs.

**MVP recommendation:** prioritize PQ-safe transparent transactions first and keep stealth disabled until a separately specified PQ stealth protocol has independent review. If stealth must ship at genesis, do not describe it as quantum-resistant and do not let it bypass mandatory PQ spend policy. A later version could use a PQ KEM such as ML-KEM for recipient discovery plus ML-DSA for spending, but protocol design, payload size and scanning performance need their own review.

Privacy quality rating for the current overall project: **4/10 as a production privacy system** (not a judgment that the primitive is useless). It has meaningful building blocks and a reasonable one-time-address concept, but lacks full confidentiality, PQ-safe spend, published threat model and independent audit. For the narrow “unlinkable receiver address” goal, the concept is stronger than the overall privacy claim.

## 5. PoW, Kaspa miner compatibility and concentration

### 5.1 Compatibility trade-off

Current PoW is inherited kHeavyHash. Retaining it is the only straightforward way to reuse existing Kaspa ASICs/Stratum clients. The bridge docs list common ASIC protocol variants and CPU/GPU miner clients. However:
- ASIC compatibility requires Qaspa node's job/template/hash validation and address payout handling to work with the bridge;
- the bridge's current examples use Kaspa address prefixes; Qaspa prefix/validation must be tested;
- verify ASICs submit valid Qaspa blocks on a private network using the exact released binaries;
- bridge is beta software and should be pinned/forked/qualified, not assumed production-safe.

### 5.2 Major unresolved security trade-off

A new low-hashrate chain using the same kHeavyHash algorithm is exposed to rented/redirected external hashpower and majority-hash attacks. ASIC compatibility and ASIC resistance are contradictory goals:
- change PoW to a unique algorithm → existing Kaspa ASICs no longer mine Qaspa;
- keep kHeavyHash → existing Kaspa ASICs can mine Qaspa, but the network may be economically cheap to overwhelm.

Fair launch and smooth emission do **not** solve a 51% attack. Per-wallet/IP caps are sybilable and should not be protocol rules. A reward ramp only affects early distribution; it cannot cap hashpower or guarantee equal ownership.

Merge-mining could potentially reuse external hashpower without forcing miners to choose one chain, but requires actual parent-chain/pool adoption and correct AuxPoW validation. Do not count it as delivered or assume it protects Qaspa until the protocol and at least one independent pool integration are proven.

**Recommendation:** keep kHeavyHash for MVP only if the project accepts and publicly discloses the initial low-security window, avoids high-value exchange deposits until sufficient independent hashpower, and has an explicit attack/confirmation policy. Do not promise 51% resistance. Before mainnet, quantify attacker cost and expected honest hashrate; if unacceptable, delay mainnet or secure committed merge-mining support. No amount of VPS hardening substitutes for hashpower.

### 5.3 Fair launch

Recommended transparent rules:
- no premine, founder allocation, private sale or hidden developer fee;
- public genesis hash and reproducible binaries published before launch;
- exact emission/initial difficulty/reward schedule committed before start;
- founders mine under the same consensus rules and disclose any founder-operated infrastructure;
- no hidden allocation through early private mining or secret launch;
- avoid arbitrary address/IP caps;
- initial reward ramp may reduce extreme first-minute advantage, but is not a sybil-resistant fairness mechanism.
A fair launch does not itself guarantee equal distribution.

## 6. Critical findings / launch blockers

| Priority | Finding | Evidence / impact | Required action |
|---|---|---|---|
| P0 | Mainnet genesis/network identity still inherited from Kaspa | `consensus/core/src/config/params.rs` mainnet params | New genesis, network magic/id, address prefix, ports, seeds, DNS, checkpoints, replay separation; verify clean sync |
| P0 | PQ coinbase-to-spend path unproven | ML-DSA account exists; test guide examples do not prove mainnet payout | Mine reward to PQ address, maturity, spend, receive, spend again on independent nodes |
| P0 | Stealth spends are Schnorr | `crypto/stealth` documents secp256k1 ECDH; `stealth_signer.rs` uses Schnorr | Disable stealth for MVP or design/review PQ-safe spend |
| P0 | Existing network E2E can false-pass | `tests/network_e2e.sh` does not mine/transfer; final PASS checks node liveness/log grep | Replace with assertions on RPC semantic results, block hashes, txids, UTXOs and balances |
| P0 | ML-DSA wallet fuzz failure unresolved | 2026-06-10 workflow failed in `wallet_mldsa_master_state`; logs now 410 | Re-run current fuzz target, reproduce/fix or explain minimized failure, add regression |
| P0 | PoW attack economics unresolved | kHeavyHash reused; new chain initially tiny hashrate | Explicit risk decision; hashrate/attack-cost model; no exchange deposits until adequate security |
| P1 | Real ASIC compatibility not demonstrated | Bridge docs support Kaspa ASIC variants, but no Qaspa hardware E2E evidence | Test at least one ASIC/real miner software against Qaspa node and PQ payout |
| P1 | Explorer is a spec, not a verified deployed app | docs/explorer files exist; repos/ absent from public tree | Start minimal read-only explorer; verify upstream license; do not port entire analytics stack |
| P1 | Testnet txgen contains a hard-coded private key | `testnet/compose/docker-compose.devnet.yml` rothschild service passes `--private-key=...` | Remove committed key; generate ephemeral test key per run; never reuse it outside disposable devnet |
| P1 | Testnet controller mounts Docker socket | Compose gives controller Docker socket access and root user | Do not expose controller in public production; local-only; remove from mainnet deployment |
| P1 | Devnet defaults/flags can mask mainnet assumptions | `--devnet`, `--enable-unsynced-mining`, `--nodnsseed` | Explicitly test mainnet config and clean bootstrap, not just devnet |
| P1 | No release artifacts found | GitHub Releases list empty | Reproducible release build and checksums; pin dependencies/commit |
| P2 | Explorer data model includes privacy-sensitive fields | spec includes view_tag/ephemeral/destination pubkey and scan endpoint | Threat-model what is public; never expose scan keys or stealth history |
| P2 | Repo branch protection absent | master reported unprotected | Protect main/master, require CI and review before public launch |

## 7. Minimal MVP architecture

### Required at genesis
1. Qaspa full node with unique genesis/network identity and deterministic consensus parameters.
2. One mandatory PQ spend path (ML-DSA-44 or 65 chosen before genesis).
3. Coinbase reward outputs spendable only through that PQ path.
4. CLI wallet only: create/restore, show address, receive, balance, send, fee estimate, backup/export.
5. kHeavyHash + qualified Stratum Bridge for solo mining; verify actual Kaspa-compatible ASIC/software.
6. Seed nodes in separate regions, RPC not publicly writable, P2P ports, DNS seeds, basic monitoring.
7. Minimal read-only explorer (blocks + transactions + network status; address balance/history only if privacy-safe).
8. Fair launch manifest, reproducible binaries, checksums, source tag, genesis hash and exact launch time.
9. A private local multi-node E2E that mines and spends real PQ funds.

### Explicitly defer
- Flutter wallet / mobile app.
- Full mining pool and payout accounting unless an existing pool operator commits.
- Stealth/private transactions until PQ-safe design and audit.
- ML-DSA master delegation/rotation if not required for the basic spend path.
- Token/NFT, rich analytics, charts, websocket extras, admin dashboards.
- New PoW/ASIC-resistant algorithm, unless the security decision rejects inherited kHeavyHash.
- Multi-month public testnet. But do not replace validation with a single smoke test.

## 8. Revised LOC estimate (CLI-only)

These are incremental changed hand-written LOC, including tests/config/docs; excludes the inherited Rusty Kaspa codebase, generated code, lockfile churn and third-party dependencies. Explorer is separated because no Qaspa implementation was found.

| Workstream | Estimated LOC |
|---|---:|
| Unique genesis/network identity, seeds, ports, address prefix, mainnet isolation | 350–800 |
| End-to-end PQ coinbase/reward + transaction script/consensus integration | 700–1,600 |
| CLI wallet PQ default path, UTXO selection, fees, change, send/receive, backup/restore | 900–1,800 |
| Fuzz/regression/consensus vectors + real multi-node monetary E2E | 500–1,200 |
| Bridge/Qaspa integration, config, miner compatibility fixes | 250–700 |
| Emission/difficulty genesis parameters and deterministic tests | 200–500 |
| Release/deployment/monitoring/minimal docs | 250–500 |
| **Core CLI mainnet subtotal** | **3,150–7,100** |
| Minimal explorer if none of prior work is recoverable | +900–2,200 |
| **CLI + minimal explorer total** | **4,050–9,300** |

Working estimate: **5–10k LOC, confidence 5/10** until the exact PQ coinbase/output design and local explorer/pool workdirs are recovered. The range is not a commitment or a line-count target. Existing code could reduce it; a change in transaction script/coinbase design, incompatible bridge or missing explorer code could increase it substantially. Avoid implementing to hit an LOC quota.

## 9. Test plan: private validation without months of public testnet

Do not call a test “E2E pass” unless it checks the final state. Minimum launch qualification:
1. Build current HEAD from clean checkout with locked dependencies.
2. Start 3–5 independent nodes with Qaspa mainnet-like parameters, no Kaspa DNS/genesis fallback.
3. Confirm each node reports same network ID/genesis and reaches same DAG state from fresh data dirs.
4. Mine real blocks to an ML-DSA-44/65 address through the same miner/bridge binaries intended for release.
5. Wait coinbase maturity; query UTXOs on another node.
6. Create PQ-signed transaction using CLI wallet; submit to node A; assert transaction appears in mempool/accepted state on B/C.
7. Mine/accept the transaction; assert block contains txid and recipient balance/UTXO updates on all nodes.
8. Restart a node from persisted data and verify state.
9. Restore wallet from backup on a clean machine/profile and repeat a spend.
10. Test malformed/forged signatures, wrong network, old Schnorr spend attempt, invalid script version, oversized sig/key, double spend, replay and fee/mass boundary.
11. Run ML-DSA KAT, unit/integration tests, fuzz targets and sanitizers where available.
12. Benchmark transaction size, validation CPU, block propagation and mempool limits.
13. Test real ASIC/miner protocol and payout address, not only the internal CPU miner.
14. Verify no test key, private key, mnemonic, controller socket or admin RPC is exposed in release config.

This is a compact closed qualification loop, not a months-long public testnet. A short public observation period and external review are still prudent for a public money network; if skipped, that is an explicit risk acceptance, not equivalent assurance.

## 10. Launch infrastructure

Budget VPS plan (illustrative, not a live quote):
- 2–3 seed/full nodes in separate regions/providers, 2–4 vCPU and 4–8 GB RAM to start; adjust after benchmark.
- one monitoring/explorer host or shared small instance initially;
- RPC bound to localhost/private network or authenticated reverse proxy; never expose unrestricted mining/admin RPC;
- firewall: P2P public, Stratum only if operating bridge, RPC private; SSH restricted;
- systemd/Docker restart, disk/DB monitoring, backup of configs and indexer only (not plaintext wallet secrets);
- public node list and DNS seeds with independent operators.
Do not select a provider or claim “anonymous hosting” as a security control. Hosting identity/privacy is separate from network security, legal obligations, and operational resilience. Never use false identities or stolen payment instruments. Avoid relying on a single host/provider.

## 11. External standards/references

- NIST FIPS 204: ML-DSA standard.
- RFC 9881: ML-DSA key/signature sizes and parameter sets.
- ETSI TR 104 239-3 V1.1.1 (2026-09): ML-DSA implementation guidance; ML-DSA-65 generally appropriate for most applications, ML-DSA-44 for smaller key/signature needs.
- Kaspa Stratum Bridge documentation in this repository; bridge is explicitly marked beta.
- Kaspa mining wiki: ASICs dominate current Kaspa mining; Stratum adapter bridges node-native work to ASIC/software miners.

## 12. Open questions to resolve from local workspaces / team

- Where is the historical local `repos/` directory? GitHub public tree excludes it; likely ignored/untracked. Recover before recreating explorer/pool.
- Was a Qaspa fork of `kaspa-explorer-ng` ever pushed under another owner/name?
- Does a local pool implementation exist, or were only pool DB volumes and a miner agent scaffolded?
- Which exact ML-DSA parameter set and address/output design was intended to ship?
- Did the last successful local `make testnet` exercise real PQ sends, or only node/Stratum mining?
- Which miner(s)/ASIC(s) were physically tested and against which commit?
- Is the chosen initial difficulty and emission schedule specified elsewhere, and is it reproducible from genesis?

## 13. Decision log / current recommendation

| Decision | Current recommendation | Status |
|---|---|---|
| Wallet UI | CLI only | Agreed for MVP |
| PQ primitive | ML-DSA, choose 44 vs 65 before genesis | Open |
| Stealth/privacy | Disable for first mainnet unless PQ-safe spend is independently reviewed | Recommended |
| PoW | Keep kHeavyHash only if ASIC compatibility is a priority and 51% risk is accepted/mitigated | Open P0 |
| Pool | Do not promise pooled payouts; start solo bridge unless pool code/operator verified | Open |
| Explorer | Minimal read-only explorer; verify recoverable local work first | Open |
| Public testnet | No multi-month requirement; closed private E2E is mandatory | Agreed direction |
| Fair launch | No premine/founder allocation/hidden fees; publish genesis and schedule | Agreed direction |
| Mainnet go/no-go | Only after all P0 checks above pass | Not ready |

**Bottom line:** Qaspa has a substantial reusable codebase and good direction for a PQ BlockDAG, but it is not yet a complete, production-qualified quantum-resistant coin. The best path is to narrow scope sharply, make every spendable coin PQ-safe, disable the current Schnorr-based stealth path for MVP, verify the mainnet identity and actual Kaspa ASIC flow, and replace smoke-test PASS with a true multi-node coinbase-to-wallet-to-wallet E2E.
# Qaspa — Stage B Release and Stage A Upgrade Acceptance

**Status:** Acceptance contract aligned with the owner-accepted B-to-A sequence; no production qualification implied.

**Parent:** [QASPA_MVP.md](QASPA_MVP.md)

This document defines what must be demonstrated before releasing transparent PQ payments in Stage B (Genesis v1), and before enabling one-time receiver unlinkability in the later Stage A update. Tests must exercise the real transaction and network boundaries. Mock-only, VM-only, API-only and warning-only results are useful lower-level evidence but cannot satisfy the end-to-end gates below.

**Stage B requires G0–G5 and G7–G9. G6 is outside B's scope, not PASS or a skipped test credited as completion.** Stage A requires G6 and requalification of every affected shared gate, including upgrade compatibility on the existing chain.

## 1. Evidence rules

1. Every result records repository, exact commit SHA, workflow/run URL, command, environment, test outcome and artifacts/logs.
2. A result applies only to the exact tested SHA. A later commit requires requalification of affected gates.
3. `queued`, `in_progress`, `skipped`, `neutral`, missing binary, unavailable service, warning-only propagation or silently omitted dataset is not PASS.
4. Tests must fail closed when a required daemon, peer, fixture, database, ASIC or API is missing.
5. Negative tests are first-class acceptance criteria.
6. Testnet-only policy overrides must be explicit and must never be confused with mainnet policy.
7. No test may use production keys or real user funds during qualification.
8. CI and local runs must clean up reliably and preserve diagnostics on failure.

## 2. Required test layers

| Layer | What it proves | What it cannot prove alone |
|---|---|---|
| Unit / property | Serialization, key handling, signatures, address and fee calculations | Network acceptance or product usability |
| Fuzz / adversarial | Parser, script, transaction, key and state-machine robustness | Economic/network security |
| VM / script | Script semantics for valid and invalid witnesses | Mempool standardness, P2P relay, wallet signing |
| Consensus integration | Transaction/block validation and rejection rules | Live propagation and wallet recovery |
| Mempool / P2P devnet | Standardness, relay and peer agreement | Independent mainnet security |
| Service integration | Node → indexer → DB → API → socket → Explorer consistency | PQ wallet or reward lifecycle |
| Full money-path E2E | Mine, mature, pay, receive, spend, restore, reorg | Independent cryptographic audit or sufficient external PoW |
| Launch rehearsal | Reproducible deployment, hardware, monitoring and operational procedures | Long-term decentralization or economic security |

## 3. G0–G9 acceptance gates

### G0 — Product and protocol freeze

- Record the owner's 5 December 2026 acceptance of B first, A later and the other conditional recommendations; distinguish accepted direction from remaining exact protocol parameters.
- Freeze the shared Stage B output/script/address serialization, compact PQ commitment, suite/version identifiers and transparent-payment threat model in a canonical specification.
- Reconcile opcode allocation with the selected upstream baseline and PR #18/#19 before assigning an encoding; an older opcode table is insufficient.
- Chain binding, signing context/mode, RNG requirements and suite migration are specified.
- Version allocation and consensus activation/upgrade policy preserve B output validation and prevent unknown semantics from bypassing PQ authorization.
- Before A, reconcile the ML-KEM and invoice-key-hash proposals into the selected canonical invoice/discovery specification and exact receiver-privacy threat model. These invoice-specific decisions do not block B; any shared output/signing rules used by B must already be frozen for B.
- Independent cryptographic review scope, reviewer and required findings disposition are recorded; complete the required review of the shared PQ contract before mainnet enablement and the additional privacy review before A.

**PASS:** the applicable release's protocol contract is frozen under the accepted direction, with unresolved constants and required review findings resolved. Product acceptance alone is not protocol or release qualification.

### G1 — Independent chain identity and genesis

- Two clean builds generate byte-identical genesis and consensus parameter manifests.
- A node configured for Qaspa rejects incompatible network identity; wrong genesis/chain identity is tested.
- P2P, RPC, wallet, miner, explorer and any participating pool/faucet resolve the same expected chain identity. Stage A additionally verifies invoice identity binding.
- Address prefix and friendly network name are not accepted as the sole security check.
- Genesis contains no hidden premine or unaccounted initial allocation.
- Fresh nodes with separate data directories sync and agree on genesis and chain tip.

**PASS:** independent operators reproduce the same genesis and all participating components fail closed on an incorrect chain identity.

### G2 — PQ transaction and consensus contract

Positive vectors:

- valid Genesis v1 PQ output and spend;
- correct ML-DSA key, signature, context, chain binding and sighash;
- canonical serialization and version handling.

Negative vectors:

- wrong key, wrong signature, truncated/oversized key or signature;
- wrong network/chain ID, suite or version;
- classical Schnorr/ECDSA fallback against a PQ-protected output;
- legacy opcode/template bypass, malformed script and alternate serialization;
- replayed transaction under another chain identity;
- invalid or missing entropy/RNG path where applicable.

**PASS:** every supported node build accepts the same valid vectors and rejects every prohibited vector. VM tests alone do not pass this gate.

### G3 — Mempool, fees and resource policy

- Stage B's compact PQ payment/reward witness (~3,739 bytes in the current candidate design) is tested through the actual contextual mempool policy, not only VM execution. Deferring invoices does not defer this shared relay requirement.
- If a larger cap is approved, it is class-aware: the new PQ class gets its explicitly reviewed bound; legacy classes retain their prior bound.
- Test 3,739 accepted for the approved PQ class, 4,001 rejected, and 2,501 still rejected for legacy classes if the proposed 4,000/2,500 policy is adopted.
- Per-element limits remain distinct from whole signature-script limits.
- Script class, dust, fee, mass, sigop and transaction-size estimators use actual serialized PQ sizes.
- Boundary tests cover 1–7 PQ inputs and realistic change/output shapes.
- ML-DSA verification cost is measured on minimum supported hardware; sigop mass is calibrated and DoS-tested.
- Invalid transactions are rejected before expensive work where possible.

**PASS:** a valid PQ transaction is admitted and relayed under normal policy; malformed/oversized/underpriced transactions are rejected with bounded resource cost.

### G4 — Wallet send, receive, backup and restore

- Create a new PQ wallet/account without silently defaulting to a classical spend path.
- Create an ordinary PQ receive address; its private key and recovery metadata are durably encrypted and persisted before exposing the address.
- Pay from a second wallet; the recipient discovers the output and confirms the expected amount.
- Send with multiple inputs, change and send-all; calculate fees/mass from actual PQ transaction shape.
- Close/reopen wallet and recover from backup on a clean machine.
- Restored wallet re-scans, rediscovers prior outputs and spends a second output.
- Wrong password, corrupted backup, stale key state and interrupted key save/address exposure are tested without losing access to previously confirmed funds.
- Wallet and backup schemas are versioned; supported recovery and downgrade behavior are explicit.
- Scan-only export cannot spend.

**PASS:** the original and restored wallet independently control the same expected funds and both complete valid PQ spends without classical fallback.

### G5 — PQ coinbase and mining reward lifecycle

- Miner submits work through the released Qaspa Stratum configuration.
- A real ASIC finds a block accepted by the Qaspa node.
- Coinbase output is compact enough for the approved consensus/serialization rules and is spendable only under the required PQ policy.
- Coinbase maturity is enforced; immature reward cannot be spent.
- Mature reward appears in wallet UTXO state and can be spent with ML-DSA.
- Wrong payout network/address and classical payout fallback are rejected.
- Emission, subsidy, fees and total supply are independently recomputed from public parameters.

**PASS:** named ASIC/firmware configuration produces an accepted Qaspa block, its reward matures, is received and is spent using the approved PQ contract.

### G6 — Stage A privacy lifecycle and B-to-A upgrade

This gate is required for A and explicitly outside the Stage B release scope. Invoice-specific checks supplement the shared G4 key-storage/recovery requirements.

- Recipient creates a fresh invoice and safely persists private key state before sharing.
- Sender imports/validates invoice and checks exact chain/suite/amount/expiry metadata.
- Payment is accepted and recipient scanner discovers the output.
- Public chain output does not directly expose the persistent recipient identity under the reviewed threat model.
- Amounts, sender inputs, timing, graph and network metadata are documented as public.
- Duplicate/reused invoice handling triggers a warning and is visible as a privacy downgrade; one-time use is not represented as a consensus uniqueness guarantee.
- Wrong password, corrupted invoice backup, rollback/stale journal and interrupted invoice save/export are tested. Key persistence must complete before invoice exposure.
- Restore and reorg do not lose or duplicate invoice/UTXO state.
- Independent cryptographic reviewer checks key anonymity, commitment properties, the selected discovery mechanism (including KEM/AEAD only if selected), context binding, replay, side channels and key erasure.

Upgrade acceptance:

- Begin with a populated Stage B chain and wallet: payment history, existing UTXOs, mining rewards, recorded balances and a B-format backup.
- Upgrade without resetting genesis, Chain ID, history, supply rules or existing UTXOs. Account for any balance changes through explicit test transactions and preserve reward maturity behavior.
- Spend existing B outputs after upgrade; restore the B backup in A software and spend the recovered B funds.
- Receive and spend new A invoice outputs, back up their newly generated keys, restore that updated backup and spend again. Demonstrate the documented limit that an old B backup cannot recover independent A keys created after it.
- Test crash-safe wallet-schema migration and recovery; document whether old software can open migrated data and prevent unsupported downgrade from corrupting it.
- For a wallet/service-only A release, unchanged released B nodes must accept, relay, mine and validate A-generated transactions under the same consensus and mempool policy. Evidence must establish compatibility rather than infer it from a VM test.
- If consensus semantics or relay policy differ, specify the affected node/miner/service updates and activation or rollout rules. Test mixed versions, relevant pre/post-activation behavior and reorg recovery; do not describe this as a wallet-only update.
- Requalify affected G2–G5 and G7–G9, including old and new payment paths, recovery, services and the upgrade runbook.
- Document that B-era public history remains visible: transfers from old outputs to fresh A destinations leave transaction edges, and co-spending invoice outputs can link them.

**PASS:** the reviewed receiver-unlinkability claim and same-chain upgrade contract pass reproducible checks; existing B funds remain usable and public documentation makes no retrospective or stronger anonymity claim.

### G7 — Multi-node network and reorg

- At least three independently configured node instances start from the same genesis.
- Valid PQ transaction propagates to peers and is included in a block.
- Peers agree on accepted transaction/block and resulting UTXO state.
- Restart, delayed peer, temporary partition and reconnection are exercised.
- Reorg removes/reinstates transactions and wallet UTXO/balance state consistently; Stage A additionally checks invoice lifecycle state.
- New node syncs from scratch and reaches the same canonical tip.
- Wrong-chain peer and incompatible protocol version are rejected or isolated as specified.

**PASS:** nodes converge to the same canonical history and wallet balances after restart, partition/reconnect and controlled reorg.

### G8 — Explorer and service consistency

- Indexer starts from genesis or a verified archive and has a documented completeness boundary.
- Node DAG/tip, indexer DB, REST API, Socket.IO and browser Explorer agree on block/transaction/acceptance state.
- Mining a new block causes observable updates end-to-end.
- Address history, balance and UTXO queries match node/wallet state for the tested PQ output classes.
- Restart/reindex/reorg repairs indexed state correctly.
- Readiness is unhealthy if required DB or node dependencies are unavailable.
- API and any participating pool verify immutable chain identity, not only a generic `mainnet/testnet/devnet` label or `isSynced`.

**PASS:** independently queried node, DB/API and browser show the same expected chain state through new blocks and recovery.

### G9 — Release and fair-launch rehearsal

- Reproducible build and checksums for node, CLI wallet and bridge.
- Fresh-machine install with documented prerequisites.
- Secure RPC/P2P exposure, firewall, secrets, backup, metrics, alerts and log retention.
- Clean genesis and supply audit; no hidden premine.
- Mining software, payout setup and launch instructions available before the public start.
- At least one rehearsal with the intended hardware and node topology.
- Operator key recovery, node replacement and incident runbook exercised.
- Resource measurements include CPU, RAM, disk growth, bandwidth, block/transaction rates and ML-DSA verification load.
- External PoW availability/concentration risks and the limits of the initial miner set are published.
- For Stage A, rehearse the documented same-chain upgrade and recovery procedure on a populated B deployment; do not replace it with a fresh-genesis installation.

**PASS:** the release can be independently installed and operated under published parameters; this is not a claim that a small initial network has mature economic security.

## 4. Required primary vertical slice for Stage B

Before broad UI, pool or Stage A privacy expansion, implement and demonstrate this smallest integrated transparent-PQ slice:

1. Start two nodes from the selected Qaspa dev genesis.
2. Create two PQ wallets with ordinary receive addresses and durable key storage.
3. Fund the payer using a valid dev-only PQ coinbase/reward path; do not use a classical-signer faucet as evidence of PQ funding.
4. The payer sends one PQ transaction to the recipient.
5. Transaction passes consensus, mempool and P2P relay.
6. The recipient receives and spends it.
7. Restart both nodes and wallets; repeat from persisted state.
8. Restore the recipient wallet from backup on a clean data directory and spend a second received output.
9. Verify wrong-chain, wrong-signature and classical-fallback negative cases.

This slice is an integration checkpoint. Stage B still requires every applicable release gate, including real ASIC reward/maturity/spend and multi-node qualification. G6 does not block B; it becomes mandatory before claiming Stage A receiver privacy.

## 5. Existing test suites: explicit boundaries

- ML-DSA unit/script/VM tests prove primitive and script behavior only.
- The direct ML-DSA P2PK two-node devnet test described in PR #19 uses a test-node-only stealth-policy override. It does not qualify Stage B's final compact PQ contract, Stage A invoices or default mainnet policy.
- PR #20's service pipeline covers the service data path; it does not prove PQ wallet signing, coinbase maturity/spend or invoice recovery.
- Existing Explorer E2E must fail when required binaries/fixtures/data are missing. A no-op seed command or readiness echo is not evidence.
- Historical workflow success is not current exact-HEAD evidence.

## 6. Evidence ledger template

| Gate | Release applicability | Commit SHA | Command/workflow | Result | Artifact/log | Reviewer | Remaining gap |
|---|---|---|---|---|---|---|---|
| G0 | B; update for A | TBD | TBD | Not run | TBD | TBD | Final protocol constants, specification and required review |
| G1 | B; preserve for A | TBD | TBD | Not run | TBD | TBD | Independent genesis and unchanged upgrade identity |
| G2 | B; requalify if affected by A | TBD | TBD | Not run | TBD | TBD | Genesis PQ consensus |
| G3 | B; requalify if affected by A | TBD | TBD | Not run | TBD | TBD | Relay/fee calibration |
| G4 | B; requalify for A wallet changes | TBD | TBD | Not run | TBD | TBD | PQ wallet recovery |
| G5 | B; requalify if affected by A | TBD | TBD | Not run | TBD | TBD | PQ reward spend |
| G6 | A only; outside B scope | TBD | TBD | Not run for A | TBD | TBD | Reviewed invoice protocol and same-chain upgrade |
| G7 | B; requalify affected A scenarios | TBD | TBD | Not run | TBD | TBD | Multi-node reorg |
| G8 | B; requalify affected A scenarios | TBD | TBD | Not run | TBD | TBD | Service consistency |
| G9 | B launch; A upgrade rehearsal | TBD | TBD | Not run | TBD | TBD | Launch/upgrade rehearsal |

Release applicability is a scope declaration, not a test result. Keep G6's A qualification visible without counting it as PASS or skipped evidence for B. No runtime result is established by this document.


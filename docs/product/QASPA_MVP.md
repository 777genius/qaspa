# Qaspa Genesis v1 — Product MVP and Delivery Plan

**Status:** Owner-accepted release direction; implementation and protocol qualification pending

**Planning baseline:** 5 December 2026  
**Owner update:** Transparent PQ payments first (Stage B), optional receiver unlinkability in a later update (Stage A). The other recommendations and plan structure are accepted as engineering direction, retaining their stated review/evidence conditions.

**Canonical repository:** `qaspa-org/qaspa`  
**Scope owner:** Qaspa product owner  
**Out of scope for this plan:** Rusty Kaspa upstream synchronization (PR #18) and implementation/security work owned by the separate PR #20 agent.

This document is the product-level source of truth for the first Qaspa network release and its receiver-privacy follow-up. The protocol specification, research reports and implementation PRs remain supporting sources. Accepted direction does not settle unspecified protocol constants or establish implementation, audit or launch readiness. Record the remaining freeze items in [OPEN_DECISIONS.md](OPEN_DECISIONS.md); do not ask the owner to reapprove the accepted release sequence.

## 1. Product definition

Qaspa is an independent proof-of-work BlockDAG L1 based on the Rusty Kaspa codebase. Its first usable release must demonstrate a real post-quantum payment lifecycle on Qaspa's own network, not merely ML-DSA library support, a VM proof of concept, a service stack, or a renamed Kaspa network.

The product goals for Genesis v1 are:

1. Independent Qaspa network identity and a reproducible genesis.
2. A clearly specified post-quantum authorization policy for protected funds.
3. A normal wallet payment lifecycle: create, receive, spend, back up, restore and spend again.
4. Transparent PQ payments in the first release, with a compatible foundation for optional one-time PQ receive invoices in the later Stage A update. Genesis v1 makes no receiver-unlinkability claim.
5. Mining and spendable rewards on the independent network, with the intended kHeavyHash / Stratum compatibility validated on real hardware.
6. A minimal explorer and operator stack that report the same canonical chain as the nodes.
7. A reproducible, observable launch rehearsal and a fair-launch procedure with no hidden premine.

Performance is a product objective, not a claim. Publish measured throughput, latency, signature verification cost, resource use and network behavior only after reproducible benchmarks.

## 2. MVP boundary

### Release sequence accepted on 5 December 2026

| Stage | Product scope | Release boundary |
|---|---|---|
| B — Genesis v1 | Transparent PQ payments, spendable PQ mining rewards, wallet recovery and a working independent network | Complete the shared PQ foundation and all Stage B acceptance gates; no invoice-privacy requirement |
| A — Later update on the same chain | Optional one-time PQ receive invoices, durable per-invoice keys, discovery, reuse warnings and reviewed receiver unlinkability | Qualify G6 and B-to-A compatibility; rerun every gate affected by the update |

The stage letters refer to the privacy alternatives in decision 9; they are not version numbers. A remains the product direction after B. Neither stage includes confidential amounts or sender/graph/network anonymity. This sequence does not itself authorize a public mainnet launch or promise a release date.

### P0 — required before the Stage B public Genesis v1 launch

| Workstream | Included | Completion evidence |
|---|---|---|
| Network identity | Unique immutable Qaspa identity, genesis commitment, network-specific address/signing binding, P2P/RPC defaults and seed configuration | Fresh nodes reject wrong-network peers/data where applicable; every participating wallet, miner and service verifies the same expected identity |
| Genesis and consensus | Independently reproducible genesis, explicit consensus parameters, DAA/emission schedule and activation policy | Independent builds produce identical genesis and parameters; consensus tests cover boundary conditions |
| PQ transaction contract | Reviewed compact PQ output for ordinary payments and rewards, versioned spend semantics, chain-bound signing domain, context/signing mode, canonical serialization and strict validation | Positive and negative consensus vectors; cross-language vectors where clients use different implementations |
| Mempool and fees | Class-aware standardness, script/witness limits, mass, sigop cost, dust and fee estimation | Exact boundary tests; valid PQ transaction relays; legacy limits are not globally weakened |
| Wallet | PQ account/signer, ordinary address creation, UTXO selection, change, send-all, fee handling, encrypted persistence and recovery | Two wallets complete a payment; restored wallet finds and spends its funds; key state is durable before a receive address is exposed |
| Upgrade compatibility | Explicit version allocation and activation rules, preservation of existing UTXO validation and a versioned wallet data/backup contract | Specification states the conditions for a wallet-only A release or a coordinated node upgrade; unknown versions cannot bypass PQ authorization |
| Mining rewards | PQ-compatible coinbase output, maturity and spend path | A block reward is accepted, matures and is spent with the required PQ authorization |
| Mining compatibility | kHeavyHash and Stratum Bridge adapted to Qaspa identity and payout contract | At least one named physical ASIC/firmware configuration mines an accepted Qaspa block; configuration is published |
| Explorer and services | Minimum network status, blocks, transactions/acceptance, address history/balance/UTXO; indexer/API/Socket.IO consistency | Explorer agrees with node and indexed DB after mining, restart and reorg scenarios |
| Release operations | Reproducible binaries/configuration, secure RPC exposure, monitoring, backups, runbook and rollback/recovery procedure | Clean-machine rehearsal succeeds; release artifacts and parameters are reproducible |
| Fair launch | Published genesis, supply/emission rules, no premine, mining software/bridge and start procedure available under equal conditions | Independent reviewer can reproduce genesis and calculate supply from public rules |

### P1 — after Stage B, including the Stage A privacy update

- Stage A: one-time invoice issue/pay/discover/reuse-warning lifecycle, encrypted per-invoice journal, backup/restore and independently reviewed receiver unlinkability. G6 is required before claiming this feature.
- Flutter UI connected to the real Rust wallet backend on one agreed native platform.
- Pool accounting and share handling; invoice-based PQ payout batches once Stage A is qualified.
- Additional ASIC families and firmware combinations.
- Expanded operational dashboards, alerting and public node/operator documentation.
- Additional wallet platforms and packaging.

P1 must not be represented as complete merely because source code or a development Compose service exists.

### P2 — explicitly deferred

- Confidential amounts, Pedersen commitments and range proofs.
- Full sender anonymity or transaction-graph anonymity.
- Network-layer anonymity such as Tor/I2P.
- Reusable public stealth/payment codes until a reviewed unlinkability construction exists.
- Stealth/private coinbase rewards.
- General smart-contract/L2 scope, marketplace/PoUW and unrelated tokenomics.
- New PoW algorithm or a new GPU miner.
- Multi-platform Flutter release and app-store distribution.

## 3. Product and cryptographic claims

The owner has accepted Stage B first, followed by Stage A. B protects spending with the selected PQ contract while amounts, destinations and transaction history remain public. A adds a conditional receiver-unlinkability claim for fresh privately delivered invoices; its detailed construction still requires review.

The previously identified mismatch between the saved ML-KEM discovery design and PR #19's invoice key-hash design is tracked in [OPEN_DECISIONS.md](OPEN_DECISIONS.md). The accepted recommendation for A is the interactive invoice key-hash path, without on-chain KEM discovery. Reconcile its canonical specification before A implementation; any shared output, commitment or signing rule used in B must be frozen and reviewed before B. PR #19's inherited Genesis-v1 invoice scope must be aligned with this newer staged product decision. Its VM PoC is not proof of the final chain-bound contract or production relayability.

### B-to-A compatibility contract

Use the same reviewed compact PQ output and signing contract for B's transparent payments/rewards and A's later fresh invoice destinations. This shared foundation is required in B; the invoice workflow can be deferred. Ordinary B addresses do not force users to reuse keys, and fresh change addresses remain sound wallet behavior without a receiver-unlinkability product claim.

If A changes only key issuance, invoice transport, scanning of already-supported destinations and wallet behavior, it can be a wallet/service update without a consensus change. If it changes output/script semantics, commitment format, signing suite/domain, consensus limits or on-chain payload rules, it needs a separately specified coordinated consensus activation. Do not promise a wallet-only update until this equivalence is demonstrated. A new genesis, new asset, snapshot or mandatory token swap is not part of the accepted B-to-A plan.

Preserve validation and spending of B UTXOs after A, and preserve access to B funds when migrating/restoring wallets. New independently generated invoice keys require updated backups; an old backup cannot recover keys it never contained. Version the wallet schema, make migration recoverable and explicitly document downgrade support. Never make unknown outputs/scripts spendable as a shortcut to future compatibility.

Freeze the shared chain ID, suite, signing domain, commitment construction, address/output versions and resource policy before B. Reconcile opcode allocation with the selected upstream baseline before assigning bytes; PR #19 reports a candidate-opcode collision with the PR #18 Toccata work. This is a concrete compatibility dependency, not a requirement to finish all upstream migration first. See the [PR #19 design snapshot](https://github.com/qaspa-org/qaspa/blob/3696ea1683149d370ec1a84a90e84235a77f0592/docs/plans/PQ_STEALTH_RECEIVE_V1.md).

Required claim boundaries:

- ML-DSA library/key/address/script support is not a complete PQ wallet payment path.
- A VM test is not proof of mempool admission, P2P relay, mining, wallet recovery or production consensus.
- Existing secp256k1 ECDH/Schnorr stealth and ML-DSA-master-to-classical-delegation flows must not be marketed as PQ-safe spending.
- Receiver unlinkability does not hide amounts, sender inputs, timing, transaction graph, IP/network origin or external invoice disclosure.
- Stage A does not erase B-era public history. Moving old funds to a fresh destination leaves a visible transaction edge, and combining invoice outputs can link them. Privacy is prospective and conditional on the reviewed receiving/spending behavior.
- A 37-byte proposed output and a roughly 3,739-byte unlocking script are design-specific measurements, not proof that current policy accepts the transaction.
- A chain label, HRP or `NETWORK_NAME` string alone is not cryptographic network identity.

## 4. Dependency order and delivery gates

The work is dependency-driven; independent service hardening can proceed in parallel, but no downstream payment claim can pass before its prerequisites.

| Gate | Required outputs | Depends on |
|---|---|---|
| G0 — Product freeze | Record accepted B-first direction; freeze the shared/B protocol, transparent threat model and upgrade contract | Accepted direction plus remaining protocol freeze items |
| G1 — Independent chain | Chain identity, genesis, network defaults, seeds and address/signing binding | G0 |
| G2 — Consensus contract | PQ output class, spend opcode/template, chain-bound sighash, signing mode and versioning | G0, G1 |
| G3 — Relay and resource policy | Mempool class rules, size limits, mass/fees/dust/sigop calibration and DoS tests | G2 |
| G4 — Wallet money path | PQ signer, UTXO selection, send/change, durable key storage and backup/restore | G2, G3 |
| G5 — Mining reward path | Compact PQ coinbase, maturity, reward spend and Stratum payout integration | G1, G2, G3 |
| G6 — Stage A privacy lifecycle | One-time invoice issue, pay, scan, consume/warn, restore, spend and B-to-A migration | Qualified B; reviewed A protocol and affected G2–G5 behavior |
| G7 — Multi-node qualification | Payment and reward scenarios across nodes, restart, reorg, wrong-network and negative tests | G1–G5 for B; repeat affected scenarios with G6 for A |
| G8 — Explorer/operator qualification | Indexer/API/Explorer reflect canonical node state and recover after reorg/restart | G1, G7 |
| G9 — Launch rehearsal | Clean install, hardware, monitoring, backup, supply audit, public parameters and runbook | G0–G5, G7, G8 for B; include G6 and upgrade rehearsal for A |

G6 is explicitly outside the Stage B release scope, not a skipped test counted as PASS. All B gates remain required. Before A, requalify the changed wallet, network, service and, if applicable, consensus behavior against the same-chain upgrade contract.

Upstream synchronization is a separate workstream. This MVP plan consumes an explicitly selected, reviewed upstream baseline; it does not require completing every upstream commit before product work can proceed. The other agent owns PR #18 and its migration ledger.

## 5. Estimates and planning assumptions

The earlier MVP audit estimated roughly 5–10k changed handwritten LOC for a narrower transparent-PQ CLI MVP and roughly 7–14k including a single Flutter native target. The later one-time receiver-unlinkability specification separately estimates 1.35–3.25k production LOC plus 1.55–3.2k tests/integration for its PQ stealth subsystem.

These estimates overlap and must not be added or subtracted mechanically. The prior **8–16.5k changed handwritten LOC including tests/configuration** is a provisional envelope for the combined B+A direction, not the Stage B estimate. The earlier 5–10k transparent-CLI range is a historical planning reference, not a newly validated forecast. Compact outputs, PQ signing, relay/fees and ordinary wallet recovery belong in B even when earlier estimates placed them in the invoice subsystem. The decision-table figure of 0–400 LOC for transparent payments means incremental privacy-specific work only; it is not the cost of a usable PQ network.

Re-estimate B and A separately after mapping the shared foundation and first working slice. Estimate confidence remains **5/10**, with no launch-date commitment. Exclude copied upstream code, generated bindings, lockfile churn and mass formatting. Flutter native UI remains a separate optional estimate of approximately 1.6–3.4k LOC.

LOC is a capacity estimate, not an acceptance criterion. Re-estimate each work package after source-level design and the first working vertical slice. Do not use the older 7–15 working-day estimate as a launch commitment; it was a low-confidence estimate for a narrower CLI candidate.

## 6. Status discipline

Use exactly these statuses in the implementation matrix:

- **Implemented** — code exists on the default branch and the specific behavior is source-verified.
- **Partial** — some implementation exists, but a required product path is missing.
- **Draft proposal** — design/test PoC exists only in an unmerged PR.
- **Unverified** — code exists, but current reproducible tests/evidence are absent.
- **Missing** — required behavior is not implemented.
- **Owner decision** — design choice is intentionally unresolved.

A queued workflow is not PASS. A successful build is not a payment E2E. A service E2E is not PQ money-path qualification. A devnet is not mainnet. A PR description is not evidence of merged implementation.

## 7. Work ownership

| Workstream | Owner |
|---|---|
| Product scope, MVP plan, open decisions and acceptance contract | Product-plan owner |
| Upstream Rusty Kaspa migration and PR #18 | Separate upstream agent |
| API hardening, service CI and PR #20 | Separate implementation/security agent |
| Shared PQ output foundation and later Stage A invoice proposal, PR #19 | Protocol implementation owner; reconcile inherited Genesis wording with this accepted sequence and independent review |
| Consensus, wallet, mining, services and release implementation | Assigned implementation owners against this plan |

The owner's accepted direction is recorded here and in the decisions document. Unspecified constants and unresolved protocol choices must be resolved before becoming Genesis rules; owner acceptance does not substitute for technical qualification or a public-launch decision.

## 8. Supporting documents

- [Monorepo and component development guide](../monorepo.md)
- [Privacy and quantum strategy](../PRIVACY_AND_QUANTUM_STRATEGY.md) — historical strategy; where it conflicts with this plan or the Genesis v1 spec, reconcile before implementation.
- [PR #19 Genesis v1 proposal](https://github.com/qaspa-org/qaspa/pull/19) — Draft proposal and test-only PoC; not merged implementation.
- [PR #20 security/service work](https://github.com/qaspa-org/qaspa/pull/20) — separate agent's implementation branch; not the complete PQ payment lifecycle.
- [PR #18 upstream migration](https://github.com/qaspa-org/qaspa/pull/18) — separate agent's upstream responsibility.
- [PR #21 README/vision](https://github.com/qaspa-org/qaspa/pull/21) — merged project presentation, not the implementation roadmap.
- [MVP acceptance and E2E contract](MVP_ACCEPTANCE.md)
- [Open Genesis decisions](OPEN_DECISIONS.md)
- [Implementation evidence matrix](IMPLEMENTATION_MATRIX.md)


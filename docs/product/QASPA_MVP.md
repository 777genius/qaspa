# Qaspa Genesis v1 — Product MVP and Delivery Plan

**Status:** Draft product plan for owner review  
**Planning baseline:** 5 December 2026  
**Canonical repository:** `qaspa-org/qaspa`  
**Scope owner:** Qaspa product owner  
**Out of scope for this plan:** Rusty Kaspa upstream synchronization (PR #18) and implementation/security work owned by the separate PR #20 agent.

This document is the product-level source of truth for the first Qaspa network release. The protocol specification, research reports and implementation PRs remain supporting sources. A proposal in this document is not an approved consensus change until the owner explicitly accepts it and the corresponding protocol specification is frozen.

## 1. Product definition

Qaspa is an independent proof-of-work BlockDAG L1 based on the Rusty Kaspa codebase. Its first usable release must demonstrate a real post-quantum payment lifecycle on Qaspa's own network, not merely ML-DSA library support, a VM proof of concept, a service stack, or a renamed Kaspa network.

The product goals for Genesis v1 are:

1. Independent Qaspa network identity and a reproducible genesis.
2. A clearly specified post-quantum authorization policy for protected funds.
3. A normal wallet payment lifecycle: create, receive, spend, back up, restore and spend again.
4. The previously accepted product direction of optional receiver unlinkability using one-time PQ receive invoices with transparent amounts. The detailed construction remains subject to cryptographic review and owner approval.
5. Mining and spendable rewards on the independent network, with the intended kHeavyHash / Stratum compatibility validated on real hardware.
6. A minimal explorer and operator stack that report the same canonical chain as the nodes.
7. A reproducible, observable launch rehearsal and a fair-launch procedure with no hidden premine.

Performance is a product objective, not a claim. Publish measured throughput, latency, signature verification cost, resource use and network behavior only after reproducible benchmarks.

## 2. MVP boundary

### P0 — required before a public Genesis v1 launch

| Workstream | Included | Completion evidence |
|---|---|---|
| Network identity | Unique immutable Qaspa identity, genesis commitment, network-specific address/invoice binding, P2P/RPC defaults and seed configuration | Fresh nodes reject wrong-network peers/data where applicable; wallet, invoice, pool and explorer verify the same expected identity |
| Genesis and consensus | Independently reproducible genesis, explicit consensus parameters, DAA/emission schedule and activation policy | Independent builds produce identical genesis and parameters; consensus tests cover boundary conditions |
| PQ transaction contract | Versioned PQ output/spend format, chain-bound signing domain, context/signing mode, canonical serialization and strict validation | Positive and negative consensus vectors; cross-language vectors where clients use different implementations |
| Mempool and fees | Class-aware standardness, script/witness limits, mass, sigop cost, dust and fee estimation | Exact boundary tests; valid PQ transaction relays; legacy limits are not globally weakened |
| Wallet | PQ account/signer, address/invoice creation, UTXO selection, change, send-all, fee handling, persistence and recovery | Two wallets complete a payment; restored wallet finds and spends its funds |
| Receive privacy | One-time invoice flow, recipient discovery, key persistence before export, encrypted backup/restore and honest privacy metadata | Invoice payment is discovered by recipient; invoice reuse warnings; no claim of amount/sender/network anonymity |
| Mining rewards | PQ-compatible coinbase output, maturity and spend path | A block reward is accepted, matures and is spent with the required PQ authorization |
| Mining compatibility | kHeavyHash and Stratum Bridge adapted to Qaspa identity and payout contract | At least one named physical ASIC/firmware configuration mines an accepted Qaspa block; configuration is published |
| Explorer and services | Minimum network status, blocks, transactions/acceptance, address history/balance/UTXO; indexer/API/Socket.IO consistency | Explorer agrees with node and indexed DB after mining, restart and reorg scenarios |
| Release operations | Reproducible binaries/configuration, secure RPC exposure, monitoring, backups, runbook and rollback/recovery procedure | Clean-machine rehearsal succeeds; release artifacts and parameters are reproducible |
| Fair launch | Published genesis, supply/emission rules, no premine, mining software/bridge and start procedure available under equal conditions | Independent reviewer can reproduce genesis and calculate supply from public rules |

### P1 — immediately after the first complete money path

- Flutter UI connected to the real Rust wallet backend on one agreed native platform.
- Pool accounting, share handling and PQ invoice-based payout batches.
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

The receiver-privacy direction previously accepted by the owner is one-time PQ receive invoices with transparent amounts. This does not by itself approve the detailed cryptographic construction.

The current saved `qaspa-pq-stealth-genesis-spec.md` describes fresh ML-DSA-44 invoice keys, ML-KEM discovery ciphertext and an encrypted note. The current Draft PR #19 instead describes a 37-byte key-hash output and explicitly excludes ML-KEM/ECDH/view tags from its interactive invoice path. These are materially different receiver-discovery protocols. The MVP does not silently combine them: choose one in [OPEN_DECISIONS.md](OPEN_DECISIONS.md) and reconcile the protocol documents before implementation. PR #19 remains a documentation/VM-PoC branch: its VM test exercises the existing legacy ML-DSA opcode and generic sighash, not the proposed Qaspa chain-bound Genesis contract. Do not advertise the proposal as implemented or relayable.

Required claim boundaries:

- ML-DSA library/key/address/script support is not a complete PQ wallet payment path.
- A VM test is not proof of mempool admission, P2P relay, mining, wallet recovery or production consensus.
- Existing secp256k1 ECDH/Schnorr stealth and ML-DSA-master-to-classical-delegation flows must not be marketed as PQ-safe spending.
- Receiver unlinkability does not hide amounts, sender inputs, timing, transaction graph, IP/network origin or external invoice disclosure.
- A 37-byte proposed output and a roughly 3,739-byte unlocking script are design-specific measurements, not proof that current policy accepts the transaction.
- A chain label, HRP or `NETWORK_NAME` string alone is not cryptographic network identity.

## 4. Dependency order and delivery gates

The work is dependency-driven; independent service hardening can proceed in parallel, but no downstream payment claim can pass before its prerequisites.

| Gate | Required outputs | Depends on |
|---|---|---|
| G0 — Product freeze | Accepted policy decisions, versioned protocol contract, threat model and scope | Owner decisions |
| G1 — Independent chain | Chain identity, genesis, network defaults, seeds, address/invoice binding | G0 |
| G2 — Consensus contract | PQ output class, spend opcode/template, chain-bound sighash, signing mode and versioning | G0, G1 |
| G3 — Relay and resource policy | Mempool class rules, size limits, mass/fees/dust/sigop calibration and DoS tests | G2 |
| G4 — Wallet money path | PQ signer, UTXO selection, send/change, invoice key lifecycle, backup/restore | G2, G3 |
| G5 — Mining reward path | Compact PQ coinbase, maturity, reward spend and Stratum payout integration | G1, G2, G3 |
| G6 — Privacy lifecycle | One-time invoice issue, pay, scan, consume/warn, restore, spend | G2, G3, G4 |
| G7 — Multi-node qualification | Payment and reward scenarios across nodes, restart, reorg, wrong-network and negative tests | G1–G6 |
| G8 — Explorer/operator qualification | Indexer/API/Explorer reflect canonical node state and recover after reorg/restart | G1, G7 |
| G9 — Launch rehearsal | Clean install, hardware, monitoring, backup, supply audit, public parameters and runbook | G1–G8 |

Upstream synchronization is a separate workstream. This MVP plan consumes an explicitly selected, reviewed upstream baseline; it does not require completing every upstream commit before product work can proceed. The other agent owns PR #18 and its migration ledger.

## 5. Estimates and planning assumptions

The earlier MVP audit estimated roughly 5–10k changed handwritten LOC for a narrower transparent-PQ CLI MVP and roughly 7–14k including a single Flutter native target. The later one-time receiver-unlinkability specification separately estimates 1.35–3.25k production LOC plus 1.55–3.2k tests/integration for its PQ stealth subsystem.

These estimates overlap and must not be added mechanically. For the combined Genesis v1 direction (independent chain, complete PQ wallet/reward path, one-time receiver privacy, services and launch rehearsal), use a **provisional 8–16.5k changed handwritten LOC including tests/configuration**, excluding copied upstream code, generated bindings, lockfile churn and mass formatting. Confidence: **5/10** until the first integrated implementation slice is measured. Flutter native UI remains a separate optional estimate of approximately 1.6–3.4k LOC.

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
| Genesis v1 PQ invoice proposal and PoC, PR #19 | Protocol implementation owner, subject to product decisions and independent cryptographic review |
| Consensus, wallet, mining, services and release implementation | Assigned implementation owners against this plan |

No product-level consensus or launch decision is inferred from an implementation PR. The owner approves unresolved protocol choices before they become Genesis rules.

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

# Phase 4 — Optional Private Receiving on the Released B Chain

**Status:** Implementation and qualification plan; no privacy or migration test is claimed complete.

**Release:** First Stage A update, after a qualified Stage B.

**Parents:** [Product scope](../QASPA_MVP.md), [acceptance](../MVP_ACCEPTANCE.md), [upgrade compatibility](../UPGRADE_COMPATIBILITY.md), [shared wallet foundation](PHASE_1_PQ_WALLET.md).

## 1. Product outcome and hard boundary

An existing B user updates the wallet and can optionally issue a fresh one-time receiving invoice. The same account, funds, chain and ordinary payment flow continue to work. There is no mandatory new wallet, token swap, transfer of all coins, new genesis or full chain reindex just to enable A.

**First A is a wallet/service feature over the exact released B consensus and relay contract.** Released B node binaries must accept, relay, mine and validate A-generated transactions. A change requiring a new opcode, commitment, signing domain, suite, address/output class, witness rule or relay limit is a separate future protocol proposal; it is not a fallback implementation of this phase.

The invoice carries a fresh compact PQ destination and the selected payment metadata. It does not put invoice identity, a persistent recipient identifier or a new discovery payload on chain. The payer needs the destination/key hash; the public key is supplied by the owner when spending under the same B contract.

A makes a conditional claim about linking fresh received outputs to a persistent recipient. Amounts, transaction edges, timing and network/RPC observations remain visible. Publicly disclosed invoices, reused destinations and co-spending can reveal associations. Historical B transactions remain public.

## 2. Evidence and dependencies

The [PR #19 design snapshot][spec] describes key-hash invoices, persistence before export, advisory expiry, ordinary matching of known hashes and backup/recovery requirements. It also warns that address checksums do not authenticate payer metadata. Its Genesis wording and draft constants must be reconciled with the accepted B-first plan; this phase does not import them as final parameters.

Existing [address-set scanning][scan], [storage export/import][storage-api], [encrypted payload][payload] and [wallet API][wallet-api] are integration points. Phase 1 qualifies their PQ payment, durable storage and recovery behavior. Do not create a second private-receive transaction engine or reuse the classical ECDH stealth scanner.

Entry evidence:

- Exact released B node, wallet and service versions, binary checksums and source SHAs.
- Frozen `docs/protocol/PQ_PAYMENT_V1.md` and public vector corpus from Phase 0/1.
- Qualified B payment/reward/backup path and recorded wallet schema/coverage semantics.
- A populated B fixture containing normal history, old UTXOs, rewards, change and a B-format backup.
- Reviewed receiver threat model and a bounded first-client scope.
- One writer for a wallet profile's issuance state. Distributed multi-device issuance is outside this release.

Only local invoice metadata, workflow and any necessary wallet/service presentation changes belong here. All shared PQ core and fee/storage primitives are counted in Phase 1.

## 3. Work packages

### P4-01 — Freeze a minimal invoice format and strict parser

**Depends on:** released B address/payment contract and reconciled privacy specification.

**Touch:** existing wallet API/CLI parsing; a small new invoice type/module as needed. Proposed artifacts: `docs/protocol/PQ_INVOICE_V1.md` and `testing/fixtures/pq_invoice_v1.json`, with format and negative-vector descriptions.

1. Bind the invoice to the exact chain and B-supported suite/destination version. The format must not infer an ambiguous network instance from a generic prefix.
2. Use the canonical compact destination, not a full public key. Include only required version/network/destination information and explicitly selected optional amount, expiry and display metadata. Add an invoice identifier only where needed by the application; do not invent an on-chain nonce or identity.
3. Freeze decimal units/precision, size limits, text/binary encoding, duplicate fields, unknown optional versus required fields and canonical round trips. Test CLI copy/paste and the first supported QR client.
4. Keep amount/expiry/label advisory and unauthenticated unless a separately reviewed authenticated request protocol is introduced. Address checksum validity is not merchant authentication.
5. Parse locally without fetching arbitrary remote URLs, executing metadata or disclosing the invoice to another service. Render untrusted text safely.
6. Confirm exact destination, network and amount before payment. Reject malformed or unsupported required information rather than silently discarding it.

**Acceptance:** deterministic round trips and cross-client fixtures; malformed, oversized, duplicate, wrong-chain and unsupported-version inputs fail clearly. Parsing cannot alter a previously confirmed payment or automatically broadcast one.

### P4-02 — Issue fresh invoices with recoverable keys

**Depends on:** Phase 1 durable key allocation/export; P4-01.

**Touch:** existing encrypted key/account storage and a small local invoice journal. Reuse the same compact PQ output builder and random key generator used by B.

1. Reserve one fresh key for one logical issuance request. Persist the reservation and request/result mapping before exposing bytes. Retries return the same committed invoice for that request rather than silently allocating more keys.
2. Keep issuance state separate from observed payments. A single invoice can receive multiple valid UTXOs; expiry and “used” labels cannot delete keys or prevent discovery.
3. Treat an uncertain export outcome as possibly exposed. Never recycle its destination to another customer merely because no payment has appeared.
4. Store invoice-to-key ownership and sensitive labels inside authenticated encryption. The public destination is allowed to leave the wallet; secrets and internal owner identifiers are not.
5. Reuse Phase 1's backup-covered inventory of independently random keys to avoid manual backup per payment. A adds invoice reservation and journal semantics; it does not implement another generator, storage commit or key-pool backup primitive.
6. When the covered inventory is exhausted, invoke Phase 1's batch replenishment/verified backup path or ask for one batch export. If coverage cannot be confirmed, stop new private-invoice issuance with a clear recovery action. Existing funds, scanning and ordinary B operations needing no new key remain usable; B fresh-key operations retain their existing coverage requirements.
7. Do not label a background copy “backed up” before it succeeds. A backup in the same failure domain has limited protection; make that visible.

**Acceptance:** concurrent requests in the supported single-writer profile get distinct destinations; replay of one issuance request is idempotent. Interruptions before/after persistence, backup acknowledgement and export cannot expose a key that was not durably retained and covered by the stated recovery guarantee. Pool exhaustion/failure does not silently issue unprotected keys.

### P4-03 — Make payer compatibility explicit

**Depends on:** P4-01–P4-02 and the B payment builder.

**Touch:** selected wallet/CLI invoice import and confirmation UI, not consensus or node validation.

1. An A-capable sender validates the invoice, creates an ordinary B transaction to its compact destination and uses normal B fee/change handling.
2. A sender without invoice parsing can still pay the underlying B destination only through an explicit address-only export/flow that preserves or separately confirms the intended amount and exact network. Do not silently strip required metadata from an unsupported invoice.
3. Unknown required fields or ambiguous networks produce an unsupported-request error with an update/manual-address alternative. Updating recipient/sender wallet UI does not require updating B node binaries.
4. Advisory expiry warns before payment; a late on-chain payment remains valid. Requested amounts do not change consensus validity.
5. Show the amount actually being sent and the fee. Invoice labels must not override the trusted network/destination or imply authenticated merchant identity.

**Acceptance:** upgraded sender and recipient complete a payment through unchanged B nodes. A legacy B sender can pay the explicitly exported canonical destination after ordinary confirmation; unsupported full invoices never become silently altered payments.

### P4-04 — Discover every payment and reconcile lifecycle state

**Depends on:** P4-02–P4-03 and Phase 1 UTXO discovery.

**Touch:** [address-set scanning][scan], existing UTXO subscriptions/processor, local invoice observations and service presentation only where needed.

1. Match outputs against all retained invoice destinations using the existing B class. No ML-KEM payload, ECDH scan key, view tag or new on-chain invoice field is needed.
2. Track actual payments by outpoint and node acceptance state. One invoice may be unpaid, partially paid, overpaid or reused; all owned outputs remain discoverable and spendable.
3. Mark reuse as a privacy downgrade, retain history and issue a new destination for a new request. Do not enforce a global spent-key registry or refuse valid late/repeated funds.
4. Treat expiry as an annotation. An expired unpaid invoice remains watched because someone can still pay it.
5. Reorg/reconnect reverses payment observations as needed, without recycling a possibly disclosed destination or deleting its key.
6. Report current funds independently from invoice business metadata. Missing old labels/requested amounts do not justify omitting recovered UTXOs or inventing invoice details.

**Acceptance:** ordinary, duplicate, late, partial and overpayments all reconcile to the exact outpoint set and balance. A reorg removes/reinstates observations without losing keys, double-counting money or reissuing an old destination as fresh.

### P4-05 — Preserve B wallets and make backup restoration safe

**Depends on:** Phase 1 storage/coverage contract; P4-02 issuance model.

**Touch:** existing wallet open/import/export and encrypted local metadata. Change the schema only if needed; use one explicit atomic version transition.

1. Open existing B wallets with the same account identity, keys, chain, balances and pending state. Keep ordinary receive/send usable whether private receiving is enabled or not.
2. If migration is needed, validate/decrypt the source, preserve a verified encrypted recovery copy, build/validate the new representation and atomically commit. Interruption leaves either the old valid state or the complete new state.
3. Distinguish **funds-key coverage** from **invoice metadata coverage**. A pre-backed batch recovers every destination key even if later labels, issuance history or requested amounts were absent from that backup. Never claim complete invoice-history recovery from key coverage alone.
4. On restoring such a batch, retain and watch **every** key, including destinations with no current payment. An unpaid invoice may already have been exported; the chain cannot prove the key was never disclosed.
5. Retire the restored batch from new issuance when its journal is stale, missing or untrusted. Generate a fresh backed-up batch for new invoices. Do not reuse keys because a scan found zero payments.
6. Preserve B UTXOs and restore B-format backups using A software. A B backup cannot contain independent A keys generated later; show that coverage boundary.
7. Require verified encrypted backup coverage for the first A batch before export. Already verified B coverage is sufficient when it includes the intended unused keys and their chain/suite interpretation; enabling A alone does not require a redundant export. Create or update a backup only when the intended keys are not covered. Payments then consume the covered batch without new manual steps. Refresh metadata backups automatically only where acknowledged, or through an explicit export.
8. Define downgrade support. Old software cannot write an unsupported schema or overwrite new keys. Rollback preserves the current key-containing wallet and backup; it cannot blindly replace them with an older B copy.
9. Keep one active writer per profile. Restoration starts a new issuance epoch/batch and does not assume coordination with stale copied profiles. Distributed multi-device issuance is separate work.

**Acceptance:** interrupt each migration boundary; B funds/backups remain usable. Restore a batch backup from before two invoices were exported, pay both after restoration, and recover/spend both outputs. New issuance uses a different destination. An absent/stale journal causes all covered keys to be retained and retired, not recycled. Any supported rollback retains new A keys.

### P4-06 — Keep privacy behavior honest and practical

**Depends on:** P4-03–P4-05.

**Touch:** existing coin selection/change, confirmations, scan transport settings and invoice presentation.

1. Deliver invoices privately through the user's chosen channel. Public posting exposes recipient associations; the wallet cannot undo that.
2. Use fresh normal change keys and avoid automatic consolidation of unrelated receipts. Prefer a suitable single input when feasible; disclose linkage when a payment requires combining invoice outputs.
3. Keep B funds spendable without a mandatory transfer/private account. Moving B funds to a fresh destination leaves a visible transaction edge.
4. Explain RPC disclosure: watching hashes through a third-party endpoint can associate them with one client. Batching alone is not anonymity. Support the existing own-node path and disclose remote-service trust.
5. Keep invoice-to-owner mappings, sensitive labels and private key material out of analytics, public explorer requests, logs and crash reports. Watch-only exports disclose their included public destination set.
6. Do not automatically refund overpayments, mix coins, add transactions or introduce hidden privacy fees. No amount, sender/graph or IP-hiding claim belongs here.

**Acceptance:** transaction bytes and public chain/RPC/explorer requests contain no new persistent owner/invoice field; legitimate private wallet metadata stays inside its authenticated local boundary. Tests cover fresh change, multi-input linkage disclosure and RPC behavior. Independent review evaluates the actual claim rather than inferring privacy from random-looking destinations.

### P4-07 — Prove A against unchanged B binaries

**Depends on:** P4-01–P4-06, required privacy review and populated B fixture.

**Touch:** Phase 1's integration harness with upgrade scenarios; proposed `testing/integration/src/pq_invoice_upgrade.rs` and `wallet/core/src/tests/pq_invoice_lifecycle.rs` if those locations fit the harness.

1. Pin **released B** node and core indexer/API/socket binaries/configuration by checksum and source SHA; keep them unchanged in the baseline compatibility run. Optional A presentation updates have a separate regression result.
2. Begin with B history, ordinary funds, rewards, change and a B backup. Record genesis/Chain ID, supply rules, balances and outpoints.
3. Update only wallet/service components needed for A. Preserve state without reinitializing the chain, requiring full index rebuild or moving user coins.
4. Spend old B UTXOs, issue/pay/discover an A invoice and spend its output through the same B nodes and core services. Verify identical consensus/relay policy, script class, fees and accepted-state indexing; matching database schemas alone are not binary compatibility evidence.
5. Restore a B backup with A software and spend B funds; restore an updated A backup and spend A funds. Include the stale-batch restore test from P4-05.
6. Repeat restart, reconnect, controlled reorg, duplicate/late payments, backup failure, issuance retry and migration interruption.
7. Requalify affected G2–G5/G7–G9 plus G6, preserving B reward maturity and ordinary payments.
8. If released B nodes reject intended A transactions or require policy exceptions, this phase fails compatibility. Fix wallet behavior or re-plan a separate future protocol change; do not quietly update test nodes to obtain PASS.

**Acceptance:** exact-SHA evidence proves old/new flows with unchanged B node/core-service binaries and normal policy. A new-genesis demo, VM result or run with every component updated is insufficient.

### P4-08 — Release the optional feature with a narrow promise

**Depends on:** P4-07 evidence and resolved review findings.

**Deliver:** canonical invoice specification/vectors, scoped compatibility matrix, upgrade/recovery instructions and user-visible privacy explanation.

1. Provide an ordinary wallet update; B balances and operations remain available without extra onboarding.
2. Enable private invoice issuance after its batch's funds-key backup coverage is ready. The initial batch may require one backup setup/export; never imply an old B backup covers future keys.
3. Document supported senders and the explicit canonical-address alternative, preserving network/amount confirmation.
4. State which invoice metadata restoration reconstructs and what remains unknown. Explain retained monitoring of old batch keys and fresh issuance from a new batch.
5. Describe privacy limits and rollback support. Do not market confidential amounts, full anonymity or historical erasure.

**Acceptance:** an independent operator follows upgrade/restoration instructions, including a supported sender without invoice parsing, without developer intervention or a new chain.

## 4. Required qualification scenarios

| Scenario | Expected result |
|---|---|
| B user updates without enabling invoices | Same account, funds and ordinary send/receive |
| First A invoice | Fresh key durable and covered by verified recovery material before exposure |
| Repeated issuance/export retry | Same logical request returns its invoice; distinct request gets another destination |
| Backup unavailable or covered pool exhausted | New issuance stops clearly; funds and monitoring remain usable |
| B backup restored by A software | B funds recover; independent later A keys are not falsely reported recoverable |
| Batch backup restored with stale/missing journal | All destinations retained/watched; batch retired for new issuance, including unpaid keys |
| Late payment to a pre-restore invoice | Funds found and spendable despite unknown business metadata |
| Partial, overpaid or duplicate invoice | Every valid outpoint credited; advisory status/reuse warning, no lost funds or automatic refund |
| Controlled reorg | Observations reverse/reapply; no key recycling or duplicate balances |
| B nodes relay/mine A payment and spend | Same released consensus, policy and fees |
| Unsupported invoice/required field | Clear error or explicit address workflow; no silently lost amount/network requirements |
| Old wallet attempts unsupported schema write | Refused without corrupting current keys or recovery copy |
| Old-to-new transfer or co-spending | Visible linkage disclosed, never described as erased |

Use the common evidence contract: exact repository/SHA, released B checksums, commands, environment, public test transactions, expected/actual outpoints and balances, logs and exclusions. Fixtures use test funds/keys only.

## 5. Simple implementation choices

Reuse B's account, storage, transaction builder, scanner, fees and output type. Add a bounded invoice record/parser, backed-up key batch and ordinary API/UI methods. Keep issuance separate from payment observations so duplicate payments do not require a large workflow engine.

Use a single-writer wallet and conservative restored-batch retirement. No distributed invoice service, mandatory cloud backup, on-chain invoice registry, new crypto suite, multi-device synchronization, generic migration framework or new database is required. Pool accounting and payout batching are separate integrations; their absence does not block this wallet feature.

## 6. Estimates

Incremental A-only changed handwritten code plus focused tests/configuration. Phase 1's shared output/signer/fees/storage and covered key-inventory primitive are excluded; P4-02 counts invoice-specific reservation/journal integration, not a second pool implementation. Scores are subjective planning judgments; reliability is conditional on correct implementation and independent review. LOC is not a calendar commitment.

| Package | LOC | Complexity /10 | Reliability /10 | Confidence /10 |
|---|---:|---:|---:|---:|
| P4-01 format/parser | 180–400 | 5 | 9 | 7 |
| P4-02 invoice reservation/journal | 350–750 | 8 | 9 | 6 |
| P4-03 payer compatibility | 180–400 | 5 | 9 | 7 |
| P4-04 discovery/lifecycle | 250–500 | 7 | 9 | 6 |
| P4-05 migration/restore/coverage | 250–550 | 8 | 9 | 5.5 |
| P4-06 privacy behavior | 150–350 | 6 | 8.5 | 6 |
| P4-07 upgrade qualification | 400–850 | 8 | 9 | 5.5 |
| P4-08 release/documentation | 100–250 | 4 | 9 | 7 |
| **Incremental A envelope** | **1,860–4,050** | **7.5** | **9 conditional** | **5.5** |

Re-estimate after the covered-batch restore prototype and first unchanged-B-node payment. Do not add the old full invoice-subsystem estimate without removing shared Phase 1 work.

[spec]: https://github.com/qaspa-org/qaspa/blob/3696ea1683149d370ec1a84a90e84235a77f0592/docs/plans/PQ_STEALTH_RECEIVE_V1.md
[scan]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/utxo/scan.rs
[storage-api]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/interface.rs
[payload]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/local/payload.rs
[wallet-api]: https://github.com/qaspa-org/qaspa/tree/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/api

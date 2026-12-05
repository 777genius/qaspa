# Qaspa Genesis v1 — Owner Decisions and Options

**Status:** Recommendations for owner decision; not approvals.  
**Parent:** [QASPA_MVP.md](QASPA_MVP.md)

Scores are engineering judgments, not cryptographic proofs. Reliability is the expected robustness if implemented correctly (10 = strongest); confidence is confidence in the recommendation/evidence (10 = strongest); complexity is implementation/maintenance difficulty (10 = hardest). LOC is a rough incremental handwritten production + test/configuration estimate. Overlapping estimates must not be summed.

The product direction of one-time PQ receiver unlinkability with transparent amounts was previously accepted by the owner. The detailed protocol, cryptographic, chain identity and Genesis policy choices below remain separate decisions unless explicitly marked otherwise.

## 1. Spending policy: strict PQ-only or mixed cryptography

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Strict PQ-only | Every spendable Genesis v1 monetary output must satisfy the approved PQ spend contract | 9.5 | 9 | 8 | 500–1,200 |
| B — Mixed | Classical and PQ output classes coexist with explicit wallet warnings | 7 | 8 | 7 | 400–1,000 |
| C — Time-bounded migration | Classical outputs are allowed initially and disabled at a scheduled sunset | 7.5 | 7 | 9 | 700–1,800 |

**Recommendation: A.** It best supports a clear post-quantum ownership claim. Fresh Genesis avoids importing classical UTXOs that cannot satisfy that claim. Main trade-off: strict enforcement must cover every consensus spend path, coinbase, scripts, legacy opcodes and upgrade rules—not just wallet defaults.

## 2. Network identity and replay domain

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Explicit 32-byte Chain ID + genesis hash | Chain ID is committed before genesis and used by P2P/RPC/wallet/invoice/signing; genesis hash is a second fingerprint | 10 | 9 | 5 | 150–350 |
| B — Genesis hash only | Final genesis hash is the immutable network identity and replay domain | 9 | 8 | 4 | 100–250 |
| C — Network enum/name only | `mainnet/testnet/devnet`, HRP or a display label identifies the network | 6 | 8 | 3 | 50–120 |

**Recommendation: A.** Avoid circular derivation by defining whether Chain ID is a pre-genesis constant committed into genesis, rather than deriving a hash from a genesis that itself contains that hash. Friendly names and HRPs are display/encoding aids, not replay protection.

## 3. ML-DSA parameter set

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — ML-DSA-44 only | One v1 suite with the smaller signature/key profile | 9 | 8.5 | 5 | 100–250 |
| B — ML-DSA-65 only | One v1 suite with a higher security category and larger resource footprint | 9.5 | 8 | 6 | 150–350 |
| C — 44 and 65 suites | Versioned support for both from Genesis | 9 | 7 | 8 | 350–800 |

**Recommendation: A, conditional on a reviewed security profile and approved randomness.** ML-DSA-44's Category 2 claim requires an approved RBG with at least 192-bit strength; below that threshold NIST IR 8547 reduces the category claim. Do not infer approved-RBG qualification from calling the OS random API. Benchmark the complete signing and verification path on minimum hardware. If the product's security target requires 65, decide before genesis rather than promising a silent migration.

## 4. Invoice key lifecycle and recovery

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Random keys + encrypted journal | Fresh random per-invoice keypairs; persist encrypted key record and backup state before invoice export | 9.5 | 9 | 6 | 300–650 |
| B — Deterministic derivation | Domain-separated derivation from wallet seed and monotonic invoice index | 8.5 | 7.5 | 7 | 250–600 |
| C — Hybrid | Seed-derived root plus unique nonce and rollback-safe encrypted journal | 9 | 7 | 8 | 400–850 |

**Recommendation: A for v1.** It avoids inventing a new HD derivation scheme. Atomic ordering is mandatory: persist and fsync encrypted private key + metadata before exposing/exporting invoice. Backup, rollback, crash, duplicate and wrong-password cases must be tested. Deterministic derivation may be revisited after a formal cross-device/rollback design.

## 5. Invoice expiry

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Advisory expiry | Expiry is invoice metadata enforced by wallet UX; late payments are surfaced clearly | 9 | 9 | 3 | 80–180 |
| B — No expiry | Invoice remains usable until the wallet marks it consumed or user revokes it | 8 | 9 | 1 | 30–80 |
| C — Consensus expiry | Consensus rejects payment after a defined time/height | 7 | 6 | 9 | 400–1,000 |

**Recommendation: A.** Keep wall-clock UX policy out of consensus in v1. Define the behavior for a late payment and do not claim that expiry cryptographically prevents payment.

## 6. Pool payouts and initial mining mode

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Pre-generated invoice batches | Pool reserves unique invoices and maintains idempotent payout batches/ledger | 9 | 8 | 7 | 500–1,200 |
| B — Online invoice per payout | Pool creates/resolves invoice for every payout at processing time | 8.5 | 7.5 | 8 | 700–1,500 |
| C — Solo-first; pool after reward E2E | Qualify coinbase and PQ reward spend before enabling pooled accounting | 9.5 | 9 | 3 | 100–250 for solo qualification; pool is later scope |

**Recommendation: C for first launch, then A.** Solo-first does not remove Stratum/ASIC compatibility. It isolates the core consensus reward path from pool accounting. A pool must not pay via the inherited classical signer or generic Kaspa network adapter.

## 7. Address and invoice transport

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Bech32m address + separate invoice format | Address remains a compact destination; invoice is a separately versioned canonical binary/text object | 9.5 | 9 | 5 | 150–350 |
| B — Canonical `qaspa:` URI | URI wraps address and explicitly parsed network/payment metadata | 8.5 | 8 | 5 | 200–450 |
| C — Everything in Bech32 | All payment metadata encoded into a single Bech32 payload | 7 | 7 | 7 | 250–600 |

**Recommendation: A.** Add a strictly parsed `qaspa:` URI wrapper only if interoperability/UX requires it. The invoice must bind exact chain ID, suite and version; address prefix alone may not distinguish all network instances.

## 8. Genesis lineage and initial allocation

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Fresh Genesis, no premine | New independent chain and no preallocated spendable balances | 10 | 9 | 6 | 250–600 |
| B — State snapshot | Import an existing state with a published snapshot manifest | 7 | 8 | 9 | 700–1,800 |
| C — Snapshot + claim migration | Import state and require claims/conversion into new PQ outputs | 8 | 6 | 10 | 1,000–2,500 |

**Recommendation: A.** It is easiest to audit and aligns with fair launch. Snapshot/claim creates difficult ownership, legacy key, allocation and PQ migration questions.

## 9. Genesis v1 privacy level

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Receiver unlinkability | One-time PQ receive invoice; transparent amount, sender inputs and graph | 9* | 8 | 9 | 2,900–6,450 |
| B — Transparent PQ only | Ordinary PQ payments; defer invoice unlinkability | 9.5 | 9 | 5 | 0–400 additional privacy-specific LOC |
| C — Confidential and anonymous | Hide amounts and sender/graph using additional proof systems | 7* | 6 | 10 | 8,000–20,000+ |

**Recommendation: A, reflecting the previously accepted product direction.** The asterisk is important: reliability is conditional on independent protocol review; no production security rating is established by the proposal or PoC. C is not Genesis v1. B is a fallback scope only if the owner explicitly changes the previously accepted privacy direction.

## 10. Coinbase and mining payout format

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Compact transparent PQ output | Coinbase pays a compact commitment/template whose only valid spend path is the approved PQ verifier | 9.5 | 8 | 8 | 450–900 |
| B — Direct ML-DSA public-key output | Put the full ML-DSA public key in coinbase output | 8 | 8 | 5 | 250–550 plus serialization/consensus changes |
| C — Classical coinbase then migration | Classical reward outputs are later converted to PQ | 5 | 7 | 9 | 600–1,400 |

**Recommendation: A, subject to a concrete script/consensus proof.** A generic script hash is not enough if arbitrary classical scripts remain spendable under a strict-PQ claim. B may exceed existing coinbase script size/serialization constraints. C conflicts with the strongest PQ ownership claim.

## 11. Signing mode, context and RNG

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Hedged signing + fixed non-empty context + chain-bound preimage | Fresh approved randomness, explicit context, fail-closed RNG and chain binding | 10 | 9 | 7 | 200–500 |
| B — Deterministic signing + context/chain binding | Deterministic mode with documented side-channel/fault model | 8 | 7 | 5 | 150–350 |
| C — Existing empty-context generic signer | Reuse current wrapper/sighash | 4 | 9 | 2 | 0–100 |

**Recommendation: A, subject to API and RNG compatibility research.** Never silently fall back to deterministic or empty-context signing when randomization/context setup fails. The PR #19 VM PoC currently uses the existing deterministic empty-context path; it does not qualify A.

## 12. Genesis v1 opcode and script-version strategy

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — New versioned Qaspa opcode/template | Add a distinct Qaspa context/chain-bound ML-DSA verifier and versioned output class; leave legacy opcode semantics unchanged | 9.5 | 8.5 | 8 | 350–800 |
| B — Redefine legacy ML-DSA opcode on Qaspa genesis | Change the existing opcode's semantics only for the new chain/genesis | 8 | 7 | 6 | 200–500 |
| C — Script-version-gated semantics | Introduce a new script version whose validation contract defines the PQ signing domain | 9 | 7.5 | 9 | 450–1,000 |

**Recommendation: A.** A new opcode/template gives the clearest compatibility boundary and avoids silently changing the meaning of an existing opcode. The candidate opcode byte identified in PR #19 is not reserved until the complete opcode map and compatibility implications are reviewed. Keep old direct-P2PK ML-DSA and legacy stealth paths explicitly classified; they must not bypass the selected strict-PQ Genesis policy.

## 13. Public-key commitment digest size and construction

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — 32-byte digest | Compact BLAKE2b-256 commitment with documented quantum second-preimage analysis and domain separation | 8.5 | 7 | 4 | 100–250 |
| B — 64-byte digest | Larger BLAKE2b-512 commitment to increase generic quantum second-preimage margin | 9 | 7.5 | 5 | 120–300 |
| C — Reviewed alternative commitment | Select a construction after formal threat analysis and independent cryptographic review | 9.5 | 6 | 9 | 250–700 |

**Recommendation: C as the review process; A or B only after the reviewer signs off.** Do not assign a NIST security category to BLAKE2b-256/512 or equate digest length directly with ML-DSA's category. The trade-off affects script size, address format, mass, wallet and indexer compatibility; freeze it before genesis.

## 14. Mempool standardness for the proposed 3,739-byte invoice witness

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Class-aware 4,000-byte cap | Allow the reviewed PQ key-hash class up to 4,000 bytes; retain 2,500 bytes for legacy classes and 2,500 per-element cap | 9 | 8.5 | 6 | 150–350 |
| B — Redesign witness below 2,500 bytes | Change the output/spend construction to fit current whole-script policy without global limit changes | 9.5 | 6 | 10 | 500–1,500 |
| C — Global 4,000/10,000-byte cap | Raise the limit for all transaction classes | 5 | 9 | 3 | 50–150 |

**Recommendation: A, only if the final canonical witness remains approximately 3,739 bytes and the contextual class check can safely identify the referenced UTXO.** C is not recommended: it broadens the legacy attack surface without need. If class-aware enforcement cannot be made correct, stop and revisit B rather than weakening policy globally.

## 15. Randomness and ML-DSA-44 security-category claim

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Approved RBG profile | Specify and qualify an approved RBG with at least 192-bit strength for an ML-DSA-44 Category 2 claim; fail closed on RNG failure | 10 | 8 | 8 | 200–500 plus platform qualification |
| B — OS RNG without category claim | Use the platform CSPRNG, document its actual assurance, and make no Category 2 deployment claim until qualified | 8.5 | 8 | 5 | 100–300 |
| C — Deterministic signing fallback | Use deterministic signing when fresh randomness is unavailable | 6 | 7 | 4 | 100–250 |

**Recommendation: A for a Category 2 claim; B is an acceptable engineering fallback only if the public security claim is reduced.** C must not be a silent fallback. PR #19 records that FIPS 204/NIST IR 8547 require an approved RBG of at least 192-bit strength for the ML-DSA-44 Category 2 claim; an ordinary OS RNG call alone does not establish that qualification.

## 16. ML-DSA dependency line and secret-key lifecycle

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Migrate to stable reviewed release | Dedicated API migration, vectors, zeroization checks, fuzzing and independent review | 9.5 | 8 | 8 | 250–700 |
| B — Pin current prerelease temporarily | Keep exact locked version, isolate wrappers, record known secret-copy limitations and block mainnet until resolved | 7 | 8 | 5 | 100–300 |
| C — Replace implementation | Evaluate another maintained implementation with compatible FIPS vectors and review evidence | 8.5 | 5.5 | 10 | 700–2,000 |

**Recommendation: A.** Do not perform a blind version bump. The PR #19 source audit identifies prerelease API and raw-seed/zeroization questions; verify the exact dependency source, stable API behavior, test vectors and secret lifetime. A dependency version alone is not an audit.

## 17. Early PoW security and miner concentration

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — Open fair launch with transparent risk | Publish genesis, miner software, emission and start time; no hidden allocation or privileged mining | 8 | 8 | 4 | 100–250 |
| B — Slow-start emission / difficulty schedule | Use a consensus-reviewed ramp while preserving open participation | 8 | 7 | 8 | 250–700 |
| C — Permissioned/whitelisted initial miners | Restrict initial block production to a known set of operators | 6 | 7 | 8 | 300–900 plus governance |

**Recommendation: A as the default product principle, with B considered only if a quantitative simulation shows a clear benefit and the owner approves a consensus change.** A public fair launch does not guarantee decentralized hashrate or prevent a large external miner from participating. Do not claim that a slow start can reliably exclude large miners; it changes issuance/difficulty incentives, not identity. C changes the trust model and should not be smuggled into a PoW launch.

## 18. Receiver discovery mechanism: ML-KEM vs invoice-only key hash

There is a material specification mismatch that must be resolved before implementation: the saved `qaspa-pq-stealth-genesis-spec.md` describes ML-KEM-768 discovery ciphertext and an encrypted note, while the current Draft PR #19 describes a 37-byte key-hash output and explicitly says the interactive invoice path does not use ML-KEM/ECDH/view tags. Both aim at one-time receiver unlinkability, but they are not the same protocol or transaction format.

| Option | Design | Reliability | Confidence | Complexity | LOC |
|---|---|---:|---:|---:|---:|
| A — ML-KEM discovery | One-time ML-KEM encapsulation and encrypted discovery note, with strict context/network binding and reviewed AEAD | 9* | 7 | 10 | 900–2,200 additional protocol/wallet/tests |
| B — Invoice key-hash only | Payer receives one-time ML-DSA public key in private invoice; chain commits to its hash; recipient scans matching key hashes without on-chain KEM payload | 9* | 8 | 7 | 350–900 |
| C — Reusable static scan key | Reusable recipient scan key plus per-payment tags/metadata | 6* | 6 | 9 | 700–1,800 |

**Recommendation: B for the first practical receiver-unlinkability slice, unless the owner explicitly requires on-chain discovery ciphertext as part of the product promise.** It avoids introducing ML-KEM and AEAD into the first payment path and is closer to the current PR #19 proposal. However, it must not be described as implementing the ML-KEM discovery design from the saved spec. If A is chosen, it needs a separate formal design and independent review of KEM key lifecycle, ciphertext validation, AEAD, metadata privacy, scan performance and backup. C is not recommended for Genesis v1 without a formal key-anonymity and unlinkability argument.

The `*` reliability rating is conditional on the threat model and independent cryptographic review; it is not a security proof.

## 19. Decisions that must be approved before genesis

The following are Genesis/consensus-affecting and must not be silently frozen by an implementation agent:

1. Strict PQ-only vs mixed spend policy.
2. Chain ID construction and commitment.
3. ML-DSA parameter set and approved-RBG security target.
4. Invoice key lifecycle/recovery semantics.
5. Canonical address and invoice transport.
6. Genesis lineage and allocation.
7. Receiver-privacy protocol version and exact threat-model claim.
8. Coinbase PQ output construction.
9. Signing mode, context and replay domain.
10. Mempool standardness limits and class-aware exception.
11. Consensus activation/upgrade policy.

The recommendations above are a coherent candidate bundle, not owner approval. Independent cryptographic review is a separate release gate, not something replaced by owner selection or AI review.

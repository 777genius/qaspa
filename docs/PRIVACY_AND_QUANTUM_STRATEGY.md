# Privacy & Quantum Resistance Strategy

> **Status (2026-12-04):** This file is a historical strategy snapshot. Its earlier “Master & Commander”, ECC delegation, secp256k1 ECDH stealth and “view tag” descriptions are NOT a valid post-quantum mainnet design. Do not use them as implementation requirements for PQ-protected funds.

## Canonical Genesis v1 decision

The selected privacy target is **receiver unlinkability with transparent amounts**.

The current protocol proposal is:
- a fresh one-time ML-DSA keypair for every receive invoice;
- a compact, domain-separated 32-byte hash of the one-time ML-DSA public key in a dedicated PQ key-hash output;
- reveal the public key only when spending;
- consensus verifies both the key hash and ML-DSA signature;
- no Schnorr/ECDSA fallback for this output type;
- no ML-KEM in the interactive one-time invoice flow.

The full normative proposal, including wallet, consensus, RPC, explorer, indexer, pool, faucet and E2E requirements, is:

- [PQ one-time receive invoice protocol — Genesis v1](plans/PQ_STEALTH_RECEIVE_V1.md)

This is a proposed design, not yet implemented or independently audited.

## What v1 privacy means

It hides the relationship between a recipient's persistent identity and individual one-time outputs from chain-only observers, provided invoices are fresh and shared privately.

It does NOT hide:
- amounts;
- sender inputs or transaction graph;
- timing and block inclusion;
- network origin/IP metadata;
- information from the payer, public invoice publication, RPC/indexer/pool logs or compromised endpoints.

Use the product description **“post-quantum one-time receive invoices with receiver unlinkability and transparent amounts.”** Do not claim full anonymity or confidential transactions.

## Important correction: ML-DSA master/delegation

A cold ML-DSA master that delegates spending to Schnorr/Ed25519 keys does not make those delegated spends post-quantum. A future quantum attacker can break the ECC spending key. Master/delegation may be used for wallet policy or PQ-safe authority, but every spend of funds marketed as PQ-protected must be authorized by ML-DSA under consensus.

## Legacy stealth implementation

The existing `crypto/stealth` and wallet stealth account use secp256k1 ECDH, view tags, public-key tweaks and Schnorr spending. Keep it separate for legacy/testnet compatibility if needed. Do not enable it as PQ-safe on Qaspa mainnet and do not reuse script version 16 for the new PQ key-hash output.

## Future privacy roadmap

- Reusable payment convenience using batches of one-time invoices can be added at wallet/application/pool level while reusing the same consensus output.
- A fully non-interactive KEM-based static payment code needs a separate protocol design and key-anonymity analysis. If it introduces new on-chain ciphertext/output semantics, assume a consensus upgrade/hard fork unless old-node compatibility is proven.
- Confidential amounts and sender anonymity require commitments/proofs and consensus changes. Assume a hard fork and migration plan.
- Network-layer privacy is a separate node/network concern.

No future privacy upgrade should be promised as a wallet-only update until compatibility with the exact old consensus rules has been demonstrated.

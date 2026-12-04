# Wallet Integration + PPLNS Reward System

**Design Document**

| Field | Value |
|-------|-------|
| Author | Engineering Team |
| Status | Draft |
| Created | 2025-12-27 |
| Last Updated | 2025-12-27 |

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Background & Motivation](#background--motivation)
3. [Goals & Non-Goals](#goals--non-goals)
4. [System Architecture](#system-architecture)
5. [High-Level Design](#high-level-design)
6. [Implementation Phases](#implementation-phases)
7. [Success Metrics](#success-metrics)
8. [Dependencies](#dependencies)
9. [Risks & Mitigations](#risks--mitigations)
10. [References](#references)

---

## Executive Summary

This document outlines the design for implementing a complete **Wallet Integration** and **PPLNS (Pay Per Last N Shares) Reward System** for Qaspa Pool. The current implementation has a critical gap: while miners can submit shares and blocks can be found, **payouts are not functional** — the `createAndBroadcastTransaction()` method returns `success: false`.

The proposed solution introduces:
1. A **flexible reward distribution system** using Strategy Pattern (PPLNS, PPS, Solo)
2. A **complete wallet module** for creating and broadcasting transactions via kaspa-wasm
3. **Production-grade** error handling, retry logic, and monitoring

**Estimated Timeline:** 15 working days

---

## Background & Motivation

### Current State

Qaspa Pool is a mining pool for the Qaspa blockchain (a Kaspa fork with stealth addresses and post-quantum signatures). The pool has:

- **Working Components:**
  - Stratum server accepting miner connections
  - Share validation with Variable Difficulty
  - Block template management
  - Block confirmation tracking (100 confirmations)
  - Stealth address cryptography
  - PostgreSQL persistence
  - Prometheus monitoring

- **Non-Working Components:**
  - Transaction creation and signing
  - Broadcasting transactions to the network
  - Fair reward distribution (currently 100% goes to block finder)

### The Problem

```typescript
// src/treasury/payout.ts, lines 260-281
private createAndBroadcastTransaction(_outputs: TransactionOutput[]): Promise<PayoutResult> {
  logger.warn('Transaction creation not yet implemented - wallet integration required');
  return Promise.resolve({
    success: false,
    error: 'Wallet integration not implemented',
  });
}
```

This means:
1. **Miners don't receive payouts** — their balance accumulates but never gets sent
2. **Unfair distribution** — only the miner who finds the block would get rewarded (if payouts worked)
3. **Pool is not production-ready** without these features

### Why Now?

The pool needs to be operational for the Qaspa mainnet launch. Without functional payouts and fair reward distribution, the pool cannot attract miners.

---

## Goals & Non-Goals

### Goals

| Priority | Goal |
|----------|------|
| P0 | Implement wallet integration to enable real payouts |
| P0 | Implement PPLNS reward distribution |
| P1 | Support multiple reward strategies (PPLNS, PPS, Solo) with runtime switching |
| P1 | Handle all edge cases (dust, coinbase maturity, network failures) |
| P2 | Comprehensive monitoring and alerting |
| P2 | Full test coverage (unit + integration + E2E) |

### Non-Goals

| Item | Reason |
|------|--------|
| Stratum V2 support | Out of scope, significant additional complexity |
| Multi-currency support | Not required for initial release |
| Web-based admin panel | Existing Flutter dashboard is sufficient |
| Hardware Security Module (HSM) | Can be added later for enterprise deployments |

---

## System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                           QASPA POOL                                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐          │
│  │   Stratum    │    │    Block     │    │    Block     │          │
│  │   Server     │───▶│   Template   │───▶│  Submission  │          │
│  │   (TCP)      │    │   Manager    │    │              │          │
│  └──────────────┘    └──────────────┘    └──────────────┘          │
│         │                                        │                   │
│         │ shares                                 │ block found       │
│         ▼                                        ▼                   │
│  ┌──────────────┐                       ┌──────────────┐            │
│  │   Shares     │                       │    Block     │            │
│  │   Storage    │                       │ Confirmation │            │
│  │   (PG)       │                       │   Service    │            │
│  └──────────────┘                       └──────────────┘            │
│         │                                        │                   │
│         │                                        │ BlockConfirmedEvent
│         │                                        ▼                   │
│         │                               ┌──────────────┐            │
│         │                               │   REWARD     │ ◀── NEW    │
│         └──────────────────────────────▶│   SERVICE    │            │
│                    shares window        │              │            │
│                                         └──────────────┘            │
│                                                 │                    │
│                                                 │ update balances    │
│                                                 ▼                    │
│                                         ┌──────────────┐            │
│                                         │   Miners     │            │
│                                         │   Balance    │            │
│                                         │   (PG)       │            │
│                                         └──────────────┘            │
│                                                 │                    │
│                                                 │ balance >= min     │
│                                                 ▼                    │
│  ┌──────────────┐                       ┌──────────────┐            │
│  │   WALLET     │◀──────────────────────│   Payout     │            │
│  │   MODULE     │   create transaction  │  Processor   │            │
│  │              │                       │              │            │
│  └──────────────┘                       └──────────────┘            │
│         │                                                            │
│         │ sign & broadcast                                           │
│         ▼                                                            │
│  ┌──────────────┐                                                   │
│  │   Qaspa      │                                                   │
│  │   Node       │                                                   │
│  │   (wRPC)     │                                                   │
│  └──────────────┘                                                   │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### Module Structure (DDD)

```
src/
├── features/
│   └── rewards/                    # NEW: Reward Distribution Feature
│       ├── domain/
│       │   ├── reward.entity.ts
│       │   ├── reward-calculation.ts
│       │   └── events/
│       │       ├── reward-calculated.event.ts
│       │       └── reward-distributed.event.ts
│       ├── application/
│       │   ├── reward.service.ts
│       │   └── handlers/
│       │       └── on-block-confirmed.handler.ts
│       ├── infrastructure/
│       │   └── postgres-reward.repository.ts
│       └── strategies/             # Strategy Pattern
│           ├── reward-strategy.interface.ts
│           ├── pplns.strategy.ts
│           ├── pps.strategy.ts
│           ├── solo.strategy.ts
│           └── strategy.factory.ts
│
├── wallet/                         # NEW: Wallet Module
│   ├── domain/
│   │   ├── wallet.interface.ts
│   │   └── transaction.entity.ts
│   ├── application/
│   │   ├── wallet.service.ts
│   │   └── utxo-selector.ts
│   ├── infrastructure/
│   │   ├── kaspa-wallet.adapter.ts
│   │   └── transaction-builder.ts
│   └── index.ts
│
├── treasury/                       # MODIFIED
│   └── payout.ts                   # Uses Wallet + RewardStrategy
│
└── config/
    └── schema.ts                   # MODIFIED: Add wallet + rewards config
```

---

## High-Level Design

### Design Principles

| Principle | Application |
|-----------|-------------|
| **SRP** (Single Responsibility) | Each strategy handles only reward calculation |
| **OCP** (Open/Closed) | New strategies can be added without modifying existing code |
| **LSP** (Liskov Substitution) | All strategies are interchangeable via interface |
| **ISP** (Interface Segregation) | Wallet split into Reader/Writer/Tracker |
| **DIP** (Dependency Inversion) | All modules depend on abstractions |

### Reward Distribution Flow

```
1. Block found by miner
   │
2. Block submitted to network
   │
3. BlockConfirmationService monitors confirmations
   │
4. After 100 confirmations: BlockConfirmedEvent
   │
5. RewardService receives event
   │
   ├── Get current strategy (PPLNS/PPS/Solo) from config
   │
   ├── Get share window from database
   │
   ├── Calculate rewards using strategy
   │
   ├── Save reward distribution to DB
   │
   └── Update miner balances (atomic increment)
   │
6. PayoutProcessor (scheduled)
   │
   ├── Get miners with balance >= minPayout
   │
   ├── Group into batches (max 50 outputs per tx)
   │
   ├── Create transactions via Wallet module
   │
   └── Broadcast and track confirmations
```

### Wallet Transaction Flow

```
1. PayoutProcessor calls wallet.sendTransaction(outputs)
   │
2. Wallet gets UTXOs from node
   │
   ├── Filter immature coinbase UTXOs
   │
   └── Check sufficient balance
   │
3. Use kaspa-wasm Generator to build transactions
   │
   ├── Generator automatically splits large payouts
   │
   └── Returns multiple PendingTransactions if needed
   │
4. Sign each transaction with pool private key
   │
5. Submit each transaction via RPC
   │
6. Track transaction IDs and update payout status
```

---

## Implementation Phases

| Phase | Duration | Deliverables |
|-------|----------|--------------|
| **1. Infrastructure** | 2 days | Config, migrations, interfaces, metrics |
| **2. Wallet Module** | 4 days | Complete wallet with retry logic |
| **3. Reward Strategies** | 4 days | PPLNS, PPS, Solo + RewardService |
| **4. Integration** | 2 days | Wire everything together |
| **5. Testing** | 2 days | Unit, integration, E2E tests |
| **6. Deployment** | 1 day | Docker, K8s, monitoring, runbooks |

**Total: 15 days**

See individual phase documents for detailed breakdowns:
- [01-infrastructure.md](./01-infrastructure.md)
- [02-wallet-module.md](./02-wallet-module.md)
- [03-reward-strategies.md](./03-reward-strategies.md)
- [04-integration.md](./04-integration.md)
- [05-testing.md](./05-testing.md)
- [06-deployment.md](./06-deployment.md)

---

## Success Metrics

### Functional Metrics

| Metric | Target |
|--------|--------|
| Payouts successfully sent | 100% of valid payouts |
| Reward calculation accuracy | 100% (verified by tests) |
| Transaction confirmation rate | > 99% |

### Performance Metrics

| Metric | Target |
|--------|--------|
| Share window query time | < 100ms for 100k shares |
| Reward calculation time | < 1s per block |
| Payout batch processing | < 5s for 50 outputs |

### Reliability Metrics

| Metric | Target |
|--------|--------|
| Payout retry success rate | > 95% within 3 retries |
| Uptime during payouts | 99.9% |

---

## Dependencies

### Internal Dependencies

| Dependency | Status | Notes |
|------------|--------|-------|
| kaspa-wasm | Available | npm: `kaspa-wasm` or local build |
| PostgreSQL | Available | v16+, main data store |
| Redis | Available | v7+, caching and rate limiting |
| Qaspa Node | Required | Must have wRPC enabled |

### External Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| async-mutex | ^0.5.0 | Thread-safe wallet operations |
| @noble/curves | ^1.4.0 | Cryptography (existing) |
| pg | ^8.13.1 | PostgreSQL client (existing) |

---

## Risks & Mitigations

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| **kaspa-wasm API changes** | Medium | High | Pin version, add wrapper layer |
| **Node RPC unavailability** | Medium | High | Retry with backoff, multi-node failover |
| **Insufficient pool balance** | Low | Critical | Alert at threshold, pause payouts |
| **Database corruption** | Low | Critical | Transactions, backups, validation |
| **Private key exposure** | Low | Critical | Env vars, encrypted files, no logging |

### Rollback Plan

1. **Quick rollback:** `git checkout v0.1.0 && npm run build`
2. **Database rollback:** Drop new tables, remove migration
3. **Config rollback:** Set `REWARD_STRATEGY=SOLO` (current behavior)
4. **Feature flag:** Can run old/new code paths in parallel

---

## References

- [Kaspa WASM SDK Documentation](https://github.com/kaspanet/rusty-kaspa/tree/master/wasm)
- [PPLNS Explained](https://en.bitcoin.it/wiki/Comparison_of_mining_pools#Reward_systems)
- [Stratum Protocol](https://en.bitcoin.it/wiki/Stratum_mining_protocol)
- [Qaspa Stealth Addresses Spec](../stealth-addresses.md)

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 0.1 | 2025-12-27 | Engineering | Initial draft |

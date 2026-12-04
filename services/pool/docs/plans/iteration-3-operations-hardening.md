# Iteration 3: Operations & Hardening (~8h)

**Цель:** Улучшить операционную готовность и добавить защитные механизмы.

**ВАЖНО:** Учитывать существующую архитектуру и не дублировать функциональность!

---

## Задачи

### 3.1 Circuit Breaker для RPC (~2h) - ИНТЕГРАЦИЯ с existing reconnect

**Проблема:** Бесконечные retry при недоступном узле блокируют работу пула.

**ВАЖНО:** `QaspaNetworkAdapter` уже имеет reconnect logic! Нужно ИНТЕГРИРОВАТЬ Circuit Breaker, а не дублировать.

**Новый файл:** `src/network/circuit-breaker.ts`

```typescript
/**
 * Circuit Breaker
 *
 * Protects against cascading failures when RPC becomes unavailable.
 * States: CLOSED (normal) -> OPEN (failing) -> HALF_OPEN (testing recovery)
 */

import logger from '../utils/logger';

export type CircuitState = 'closed' | 'open' | 'half-open';

export interface CircuitBreakerConfig {
  /** Failures before opening circuit */
  failureThreshold: number;
  /** Time before attempting recovery */
  resetTimeoutMs: number;
  /** Successful calls in half-open before closing */
  halfOpenMaxCalls: number;
  /** Name for logging */
  name: string;
}

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 3,
  name: 'circuit-breaker',
};

export class CircuitBreaker {
  private failures = 0;
  private successes = 0;
  private state: CircuitState = 'closed';
  private lastFailureTime = 0;
  private readonly config: CircuitBreakerConfig;

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Execute function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if circuit should transition from open to half-open
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime >= this.config.resetTimeoutMs) {
        this.transitionTo('half-open');
      } else {
        throw new Error(`Circuit breaker ${this.config.name} is OPEN - requests blocked`);
      }
    }

    // In half-open state, limit concurrent calls
    if (this.state === 'half-open' && this.successes >= this.config.halfOpenMaxCalls) {
      // Wait for current test calls to complete
      throw new Error(`Circuit breaker ${this.config.name} is HALF_OPEN - waiting for recovery test`);
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    if (this.state === 'half-open') {
      this.successes++;
      if (this.successes >= this.config.halfOpenMaxCalls) {
        this.transitionTo('closed');
      }
    } else {
      // Reset failure count on success in closed state
      this.failures = 0;
    }
  }

  private onFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();

    if (this.state === 'half-open') {
      // Any failure in half-open reopens the circuit
      this.transitionTo('open');
    } else if (this.failures >= this.config.failureThreshold) {
      this.transitionTo('open');
    }
  }

  private transitionTo(newState: CircuitState): void {
    const oldState = this.state;
    this.state = newState;

    if (newState === 'closed') {
      this.failures = 0;
      this.successes = 0;
      logger.info(`Circuit breaker ${this.config.name}: CLOSED (recovered)`);
    } else if (newState === 'open') {
      this.successes = 0;
      logger.warn(`Circuit breaker ${this.config.name}: OPEN (${this.failures} failures)`);
    } else if (newState === 'half-open') {
      this.successes = 0;
      logger.info(`Circuit breaker ${this.config.name}: HALF_OPEN (testing recovery)`);
    }
  }

  getState(): CircuitState {
    return this.state;
  }

  getFailures(): number {
    return this.failures;
  }

  /**
   * Manually reset the circuit breaker
   */
  reset(): void {
    this.transitionTo('closed');
  }
}
```

**Интеграция в `src/network/qaspa-adapter.ts`:**

```typescript
import { CircuitBreaker } from './circuit-breaker';

export class QaspaNetworkAdapter implements NetworkAdapter {
  // Добавить после других private полей:
  private readonly circuitBreaker = new CircuitBreaker({
    name: 'rpc',
    failureThreshold: 5,
    resetTimeoutMs: 30000,
    halfOpenMaxCalls: 3,
  });

  // Обернуть критичные RPC вызовы:
  async getBlockTemplate(payAddress: string, extraData = ''): Promise<BlockTemplate> {
    if (!this._isConnected || !this.rpcClient) {
      throw new Error('Not connected to node');
    }

    return this.circuitBreaker.execute(async () => {
      // ... existing implementation ...
    });
  }

  async submitBlock(block: Block): Promise<SubmitResult> {
    if (!this._isConnected || !this.rpcClient) {
      throw new Error('Not connected to node');
    }

    return this.circuitBreaker.execute(async () => {
      // ... existing implementation ...
    });
  }

  // Добавить getter для метрик
  getCircuitBreakerState(): string {
    return this.circuitBreaker.getState();
  }
}
```

---

### 3.2 Stratum Hardening (~1h) - БЕЗ дублирования address validation!

**ВАЖНО:** `QaspaNetworkAdapter.validateAddress()` УЖЕ СУЩЕСТВУЕТ! Не создавать отдельный validator.

**Файл:** `src/stratum/connection.ts` - добавить валидацию:

```typescript
// В начало файла - импорт
import type { NetworkAdapter } from '../network/types';

// В constructor - добавить параметр
constructor(
  id: string,
  socket: Socket,
  config: Config,
  callbacks: ConnectionCallbacks,
  private readonly networkAdapter?: NetworkAdapter  // Опционально для валидации
) {
  // ... existing ...
}

// В handleAuthorize - добавить валидации
private handleAuthorize(message: StratumMessage): void {
  if (!Array.isArray(message.params) || message.params.length < 2) {
    this.sendError(message.id ?? 0, 24, 'Invalid params');
    return;
  }

  const workerString = String(message.params[0]);
  const password = String(message.params[1]);

  // NEW: Password length limit (DoS protection)
  if (password.length > 128) {
    logger.warn(`Password too long from ${this.remoteAddress}`);
    this.sendError(message.id ?? 0, 24, 'Password too long');
    return;
  }

  const { workerName, address, stealthAddress } = this.parseWorkerString(workerString);

  // NEW: Validate address using existing NetworkAdapter method
  if (address && !stealthAddress && this.networkAdapter) {
    if (!this.networkAdapter.validateAddress(address)) {
      logger.warn(`Invalid address from ${this.remoteAddress}: ${address.substring(0, 20)}...`);
      this.sendError(message.id ?? 0, 24, 'Invalid payout address');
      return;
    }
  }

  // ... rest of existing code ...
}
```

**Обновить StratumServer для передачи networkAdapter:**

```typescript
// В src/stratum/server.ts - при создании connection
const connection = new StratumConnection(
  connectionId,
  socket,
  this.config,
  callbacks,
  this.networkAdapter  // Передать adapter
);
```

---

### 3.3 Complete .env.example (~1h)

**Файл:** `.env.example` - полная документация:

```env
# =============================================================================
# QASPA POOL CONFIGURATION
# =============================================================================

# Environment: development | production | test
NODE_ENV=production

# Log level: error | warn | info | debug
LOG_LEVEL=info

# =============================================================================
# NETWORK
# =============================================================================

# Network: mainnet | testnet | devnet
NETWORK_ID=mainnet

# RPC endpoint (choose one)
# NETWORK_GRPC_URL=grpc://localhost:16110
NETWORK_WRPC_URL=wss://mainnet.qaspa.network:17110

# =============================================================================
# DATABASE (Required)
# =============================================================================

# PostgreSQL connection string
DATABASE_URL=postgres://user:password@localhost:5432/qaspa_pool

# Connection pool size (1-100)
DATABASE_POOL_SIZE=10

# =============================================================================
# REDIS (Required)
# =============================================================================

REDIS_URL=redis://localhost:6379

# =============================================================================
# POOL CONFIGURATION
# =============================================================================

# Pool payout address (REQUIRED - your Qaspa address)
POOL_ADDRESS=qaspa:your_pool_address_here

# Extra data in coinbase (pool name)
POOL_EXTRA_DATA=MyPool

# Pool fee percentage (0-100)
POOL_FEE_PERCENT=1.0

# Enable stealth address payouts
POOL_STEALTH_PAYOUTS_ENABLED=true

# Minimum payout in sompi (1 QAS = 100000000 sompi)
POOL_MIN_PAYOUT=100000000

# Payout processing interval (ms)
POOL_PAYOUT_INTERVAL_MS=3600000

# Maximum payouts per transaction
POOL_MAX_PAYOUTS_PER_TX=50

# =============================================================================
# STRATUM SERVER
# =============================================================================

# VarDiff port (recommended for most miners)
STRATUM_PORT=3333

# Fixed difficulty port
STRATUM_VARDIFF_PORT=3334

# Maximum concurrent connections
STRATUM_MAX_CONNECTIONS=10000

# Initial difficulty (before VarDiff adjusts)
STRATUM_INITIAL_DIFFICULTY=512

# Target shares per minute (for VarDiff)
STRATUM_SHARES_PER_MINUTE=20

# Rate limiting
STRATUM_MAX_SHARES_PER_SECOND=10
STRATUM_MAX_INVALID_SHARES_PERCENT=50
STRATUM_BAN_DURATION_MS=600000

# =============================================================================
# MONITORING
# =============================================================================

# Prometheus metrics and health check port
MONITORING_PORT=9300

# =============================================================================
# WALLET (Optional - required for payouts)
# =============================================================================

# Option 1: Direct private key (DEVELOPMENT ONLY!)
# WARNING: Do not use in production!
# WALLET_PRIVATE_KEY=your_hex_private_key

# Option 2: Encrypted key file (RECOMMENDED for production)
WALLET_PRIVATE_KEY_FILE=/app/wallet/key.encrypted
WALLET_KEY_PASSWORD=your_strong_password_here

# Minimum pool balance to maintain (pause payouts if below)
WALLET_MIN_POOL_BALANCE=10000000000

# Maximum outputs per transaction
WALLET_MAX_OUTPUTS_PER_TX=50

# Retry configuration
WALLET_MAX_RETRIES=3
WALLET_RETRY_DELAY_MS=5000

# =============================================================================
# REWARDS
# =============================================================================

# Strategy: PPLNS | PPS | SOLO
REWARD_STRATEGY=PPLNS

# Pool fee for rewards (usually same as POOL_FEE_PERCENT)
REWARD_POOL_FEE_PERCENT=1

# PPLNS window size (number of shares)
PPLNS_WINDOW_SIZE=100000

# Minimum shares before using PPLNS
MIN_SHARES_FOR_PPLNS=10

# PPS share value in sompi (only for PPS strategy)
# PPS_SHARE_VALUE=

# =============================================================================
# PAYOUT
# =============================================================================

# Minimum payout amount (sompi)
PAYOUT_MIN_AMOUNT=100000000

# Maximum amount per transaction (sompi)
PAYOUT_MAX_AMOUNT_PER_TX=1000000000000000

# Processing interval (ms)
PAYOUT_INTERVAL_MS=600000

# Confirmation check interval (ms)
PAYOUT_CONFIRMATION_INTERVAL_MS=60000

# Maximum retries for failed payouts
PAYOUT_MAX_RETRIES=3

# Timeout for stuck transactions (ms)
PAYOUT_TIMEOUT_MS=3600000

# =============================================================================
# BLOCKS
# =============================================================================

# Required confirmations before distributing rewards
BLOCKS_CONFIRMATIONS_REQUIRED=100

# Block status polling interval (ms)
BLOCKS_POLL_INTERVAL_MS=10000
```

---

### 3.4 Additional Metrics (~1h)

**Файл:** `src/monitoring/metrics.ts` - добавить:

```typescript
// =============================================================================
// CIRCUIT BREAKER METRICS
// =============================================================================

export const circuitBreakerState = new Gauge({
  name: 'qaspa_pool_circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=half-open, 2=open)',
  labelNames: ['name'],
});

// Map state to numeric value
export function updateCircuitBreakerMetric(name: string, state: string): void {
  const stateMap: Record<string, number> = {
    'closed': 0,
    'half-open': 1,
    'open': 2,
  };
  circuitBreakerState.labels(name).set(stateMap[state] ?? -1);
}

// =============================================================================
// PAYOUT LOCK METRICS
// =============================================================================

export const minersLocked = new Gauge({
  name: 'qaspa_pool_miners_payout_locked',
  help: 'Number of miners currently locked for payout',
});

export const staleLockCleanups = new Counter({
  name: 'qaspa_pool_stale_lock_cleanups_total',
  help: 'Total stale payout locks cleaned up',
});
```

**Обновить `startMetricsUpdater` для circuit breaker:**

```typescript
export function startMetricsUpdater(
  templateManager: TemplateManager,
  networkAdapter?: QaspaNetworkAdapter
): () => void {
  const interval = setInterval(() => {
    // ... existing code ...

    // Circuit breaker state
    if (networkAdapter) {
      updateCircuitBreakerMetric('rpc', networkAdapter.getCircuitBreakerState());
    }
  }, 5000);

  return () => clearInterval(interval);
}
```

---

### 3.5 Structured Logging with Request ID (~2h)

**ОПЦИОНАЛЬНО** - можно отложить, т.к. текущий logging достаточен.

Если нужно, добавить в `src/utils/logger.ts`:

```typescript
import { randomUUID } from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';

// Request context for tracing
export const requestContext = new AsyncLocalStorage<{ requestId: string }>();

export function getRequestId(): string {
  return requestContext.getStore()?.requestId ?? 'no-context';
}

export function withRequestId<T>(fn: () => T): T {
  return requestContext.run({ requestId: randomUUID() }, fn);
}

// Update logger format to include requestId
const customFormat = winston.format.printf(({ level, message, timestamp, ...meta }) => {
  const requestId = getRequestId();
  if (requestId !== 'no-context') {
    return JSON.stringify({ timestamp, level, requestId, message, ...meta });
  }
  return JSON.stringify({ timestamp, level, message, ...meta });
});
```

---

## Checklist

- [ ] CircuitBreaker class создан
- [ ] Circuit breaker интегрирован в QaspaNetworkAdapter
- [ ] getCircuitBreakerState() getter добавлен
- [ ] Password length validation (128 chars max)
- [ ] Address validation через существующий networkAdapter.validateAddress()
- [ ] NetworkAdapter передаётся в StratumConnection
- [ ] .env.example полностью документирован
- [ ] Circuit breaker metrics добавлены
- [ ] Payout lock metrics добавлены
- [ ] Metrics updater обновлён
- [ ] TypeScript check проходит

---

## Критические файлы

- `src/network/circuit-breaker.ts` (new)
- `src/network/qaspa-adapter.ts`
- `src/stratum/connection.ts`
- `src/stratum/server.ts`
- `src/monitoring/metrics.ts`
- `.env.example`

---

## НЕ ДЕЛАТЬ (уже существует)

- ❌ `src/utils/address-validator.ts` - использовать `networkAdapter.validateAddress()`
- ❌ Дублировать reconnect logic - Circuit Breaker дополняет, не заменяет

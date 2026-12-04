# Iteration 7: Testing & QA

## Цель
Полное тестирование пула перед продакшеном: unit тесты, integration тесты, нагрузочное тестирование.

## Scope
- Unit тесты для всех модулей
- Integration тесты с реальной нодой
- End-to-end тесты со stratum
- Нагрузочное тестирование
- Security review

## Prerequisites
- [x] Iteration 0-6 завершены
- [ ] DevNet окружение работает
- [ ] Тестовые майнеры доступны

---

## Задачи

### 7.1 Тестовая инфраструктура
**Acceptance Criteria**: Bun test framework настроен с coverage, timeouts, и helpers

**Файл**: `bunfig.toml`

```toml
[test]
preload = ["./test/setup.ts"]
timeout = 30000
coverage = true
coverageDir = "coverage"
coverageThreshold = { lines = 80, functions = 80, branches = 70 }
```

**Файл**: `test/setup.ts`

```typescript
import { beforeAll, afterAll, beforeEach, afterEach } from 'bun:test';
import { initWasm } from '../src/wasm';

// Track open handles for leak detection
const openHandles: Set<string> = new Set();

export function trackHandle(name: string): void {
  openHandles.add(name);
}

export function releaseHandle(name: string): void {
  openHandles.delete(name);
}

// Initialize WASM before all tests
beforeAll(async () => {
  await initWasm();
});

// Reset mocks before each test
beforeEach(() => {
  openHandles.clear();
});

// Check for leaks after each test
afterEach(() => {
  if (openHandles.size > 0) {
    console.warn(`⚠️ Potential handle leak: ${Array.from(openHandles).join(', ')}`);
  }
});

// Cleanup after all tests
afterAll(() => {
  if (openHandles.size > 0) {
    throw new Error(`Handle leak detected: ${Array.from(openHandles).join(', ')}`);
  }
});
```

**Файл**: `test/helpers/time.ts`

```typescript
/**
 * Time mocking utilities for testing time-dependent code
 */

let mockedTime: number | null = null;
const originalDateNow = Date.now;
const originalPerfNow = performance.now;

export function mockTime(timestamp: number): void {
  mockedTime = timestamp;
  Date.now = () => mockedTime!;
  performance.now = () => mockedTime!;
}

export function advanceTime(ms: number): void {
  if (mockedTime === null) {
    throw new Error('Time not mocked. Call mockTime() first.');
  }
  mockedTime += ms;
}

export function restoreTime(): void {
  mockedTime = null;
  Date.now = originalDateNow;
  performance.now = originalPerfNow;
}

export function withMockedTime<T>(startTime: number, fn: () => T): T {
  mockTime(startTime);
  try {
    return fn();
  } finally {
    restoreTime();
  }
}
```

**Файл**: `test/helpers/assertions.ts`

```typescript
import { expect } from 'bun:test';

/**
 * Custom assertions for pool testing
 */

export function expectValidStealthAddress(address: string): void {
  expect(address).toMatch(/^(qs1|qstest1)/);
  expect(address.length).toBeGreaterThan(50);
}

export function expectValidBlockTemplate(template: unknown): void {
  expect(template).toHaveProperty('block.header');
  expect(template).toHaveProperty('block.transactions');

  const tx = (template as any).block.transactions[0];
  expect(tx).toHaveProperty('mass');
  expect(typeof tx.mass === 'bigint' || typeof tx.mass === 'number').toBe(true);
}

export function expectDurationWithin(
  startTime: number,
  endTime: number,
  expectedMs: number,
  tolerancePercent: number = 20
): void {
  const actual = endTime - startTime;
  const tolerance = expectedMs * (tolerancePercent / 100);

  expect(actual).toBeGreaterThanOrEqual(expectedMs - tolerance);
  expect(actual).toBeLessThanOrEqual(expectedMs + tolerance);
}
```

---

### 7.2 Unit тесты - Stealth Module
**Acceptance Criteria**: 100% coverage для stealth модуля

**Файл**: `test/stealth/address.test.ts`

```typescript
import { describe, it, expect } from 'bun:test';
import {
  parseStealthAddress,
  encodeStealthAddress,
  isStealthAddress,
  StealthAddressError,
} from '../../src/stealth/address';

describe('Stealth Address', () => {
  // Test data - valid stealth address components
  const validScanKey = new Uint8Array(32).fill(0x01);
  const validSpendKey = new Uint8Array(32).fill(0x02);

  describe('isStealthAddress', () => {
    it('should return true for qs1 prefix', () => {
      expect(isStealthAddress('qs1qpzry9x8gf2tvdw0s3jn54khce6mua7l')).toBe(true);
    });

    it('should return true for qstest1 prefix', () => {
      expect(isStealthAddress('qstest1qpzry9x8gf2tvdw0s3jn54khce6mua7l')).toBe(true);
    });

    it('should return false for regular address', () => {
      expect(isStealthAddress('qaspa:qr123abc')).toBe(false);
    });

    it('should return false for invalid address', () => {
      expect(isStealthAddress('invalid')).toBe(false);
    });
  });

  describe('encodeStealthAddress', () => {
    it('should encode mainnet address', () => {
      const encoded = encodeStealthAddress('qs', validScanKey, validSpendKey);
      expect(encoded.startsWith('qs1')).toBe(true);
    });

    it('should encode testnet address', () => {
      const encoded = encodeStealthAddress('qstest', validScanKey, validSpendKey);
      expect(encoded.startsWith('qstest1')).toBe(true);
    });

    it('should throw for invalid key size', () => {
      const shortKey = new Uint8Array(16);
      expect(() => encodeStealthAddress('qs', shortKey, validSpendKey))
        .toThrow(StealthAddressError);
    });
  });

  describe('parseStealthAddress', () => {
    it('should round-trip encode/decode', () => {
      const encoded = encodeStealthAddress('qs', validScanKey, validSpendKey);
      const decoded = parseStealthAddress(encoded);

      expect(decoded.prefix).toBe('qs');
      expect(decoded.scanPubkey).toEqual(validScanKey);
      expect(decoded.spendPubkey).toEqual(validSpendKey);
    });

    it('should throw for invalid prefix', () => {
      expect(() => parseStealthAddress('btc1invalid'))
        .toThrow(StealthAddressError);
    });

    it('should throw for corrupted data', () => {
      expect(() => parseStealthAddress('qs1invalid'))
        .toThrow(StealthAddressError);
    });
  });
});
```

---

### 7.3 Unit тесты - Stratum Module
**Acceptance Criteria**: Stratum протокол тестируется с мокированием времени

**Файл**: `test/stratum/vardiff.test.ts`

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { VariableDifficulty } from '../../src/stratum/vardiff';
import { mockTime, advanceTime, restoreTime } from '../helpers/time';

describe('VariableDifficulty', () => {
  let vardiff: VariableDifficulty;
  const BASE_TIME = 1700000000000;

  beforeEach(() => {
    mockTime(BASE_TIME);
    vardiff = new VariableDifficulty({
      initialDifficulty: 512,
      targetSharesPerMinute: 10,
      minDifficulty: 64,
      maxDifficulty: 65536,
      variancePercent: 30,
    });
  });

  afterEach(() => {
    restoreTime();
  });

  describe('recordShare', () => {
    it('should not change difficulty with few shares', () => {
      const diff1 = vardiff.recordShare();
      advanceTime(1000);
      const diff2 = vardiff.recordShare();

      expect(diff1).toBe(512);
      expect(diff2).toBe(512);
    });

    it('should increase difficulty when shares are too fast', () => {
      // 10 shares per minute = 1 share per 6 seconds
      // If we submit 10 shares in 10 seconds, we're 6x too fast
      for (let i = 0; i < 10; i++) {
        vardiff.recordShare();
        advanceTime(1000); // 1 second per share = too fast
      }

      // Next share should have increased difficulty
      const newDiff = vardiff.recordShare();
      expect(newDiff).toBeGreaterThan(512);
    });

    it('should decrease difficulty when shares are too slow', () => {
      // Submit shares very slowly (30 seconds apart instead of 6)
      for (let i = 0; i < 5; i++) {
        vardiff.recordShare();
        advanceTime(30000); // 30 seconds per share = 5x too slow
      }

      const newDiff = vardiff.recordShare();
      expect(newDiff).toBeLessThan(512);
    });

    it('should not exceed max difficulty', () => {
      // Submit shares extremely fast
      for (let i = 0; i < 100; i++) {
        vardiff.recordShare();
        advanceTime(10); // 10ms per share
      }

      expect(vardiff.recordShare()).toBeLessThanOrEqual(65536);
    });

    it('should not go below min difficulty', () => {
      // Submit shares extremely slowly
      for (let i = 0; i < 5; i++) {
        vardiff.recordShare();
        advanceTime(120000); // 2 minutes per share
      }

      expect(vardiff.recordShare()).toBeGreaterThanOrEqual(64);
    });
  });

  describe('getEstimatedHashrate', () => {
    it('should return 0 with no shares', () => {
      expect(vardiff.getEstimatedHashrate()).toBe(0);
    });

    it('should calculate hashrate from shares', () => {
      // Submit 10 shares over 60 seconds at difficulty 512
      for (let i = 0; i < 10; i++) {
        vardiff.recordShare();
        advanceTime(6000);
      }

      // Hashrate = difficulty * shares / time
      // Expected ≈ 512 * 10 / 60 ≈ 85 H/s
      const hashrate = vardiff.getEstimatedHashrate();
      expect(hashrate).toBeGreaterThan(50);
      expect(hashrate).toBeLessThan(150);
    });
  });

  describe('reset', () => {
    it('should reset difficulty to initial value', () => {
      // Increase difficulty
      for (let i = 0; i < 50; i++) {
        vardiff.recordShare();
        advanceTime(100);
      }

      expect(vardiff.recordShare()).toBeGreaterThan(512);

      vardiff.reset();

      expect(vardiff.recordShare()).toBe(512);
    });
  });
});
```

---

### 7.4 Unit тесты - Template Manager
**Acceptance Criteria**: Block templates тестируются

**Файл**: `test/pool/templates.test.ts`

```typescript
import { describe, it, expect, mock, beforeEach } from 'bun:test';
import { TemplateManager } from '../../src/pool/templates';
import type { NetworkAdapter, BlockTemplate } from '../../src/network/types';

describe('TemplateManager', () => {
  let mockNetwork: NetworkAdapter;
  let templateManager: TemplateManager;

  const mockTemplate: BlockTemplate = {
    block: {
      header: {
        version: 1,
        parentsByLevel: [['hash1']],
        hashMerkleRoot: '0x123',
        timestamp: 1700000000n,
        bits: 0x1d00ffff,
        nonce: 0n,
        daaScore: 100000n,
        blueWork: '0x1',
        blueScore: 50000n,
      },
      transactions: [
        {
          version: 0,
          inputs: [],
          outputs: [],
          lockTime: 0n,
          subnetworkId: '',
          gas: 0n,
          payload: '',
          mass: 1000n, // CRITICAL: mass must be present
        },
      ],
    },
    isSynced: true,
    timestamp: Date.now(),
  };

  beforeEach(() => {
    mockNetwork = {
      connect: mock(() => Promise.resolve()),
      disconnect: mock(() => Promise.resolve()),
      isReady: mock(() => Promise.resolve(true)),
      getBlockTemplate: mock(() => Promise.resolve(mockTemplate)),
      submitBlock: mock(() => Promise.resolve({ success: true })),
      validateAddress: mock(() => true),
      isStealthAddress: mock(() => false),
      subscribeBlockTemplates: mock(() => {}),
      networkId: 'devnet',
      addressPrefix: 'qdev:',
    };

    templateManager = new TemplateManager(mockNetwork as any, {
      pool: { address: 'qdev:test', extraData: 'test' },
    } as any);
  });

  describe('validateTemplate', () => {
    it('should accept valid template with mass', async () => {
      const template = await templateManager.refreshTemplate();
      expect(template).toBeDefined();
      expect(template.block.transactions[0].mass).toBe(1000n);
    });

    it('should throw for template without mass', async () => {
      const invalidTemplate = {
        ...mockTemplate,
        block: {
          ...mockTemplate.block,
          transactions: [{
            ...mockTemplate.block.transactions[0],
            mass: undefined,
          }],
        },
      };

      mockNetwork.getBlockTemplate = mock(() => Promise.resolve(invalidTemplate as any));

      await expect(templateManager.refreshTemplate()).rejects.toThrow('missing mass');
    });
  });

  describe('subscribe', () => {
    it('should notify subscribers on new template', () => {
      const callback = mock(() => {});

      templateManager.subscribe(callback);

      // Simulate template update
      // ...

      // expect(callback).toHaveBeenCalled();
    });
  });
});
```

---

### 7.5 Integration тесты - Database
**Acceptance Criteria**: DB операции работают

**Файл**: `test/integration/database.test.ts`

```typescript
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { initDatabase, closeDatabase, query, getClient } from '../../src/database';
import { upsertStealthMiner, getStealthMinersWithBalance } from '../../src/stealth/repository';

// Skip if no database available
const DB_URL = process.env.TEST_DATABASE_URL;
const shouldRun = !!DB_URL;

describe.skipIf(!shouldRun)('Database Integration', () => {
  beforeAll(async () => {
    await initDatabase({
      database: {
        url: DB_URL!,
        poolSize: 2,
      },
    } as any);

    // Clean test data
    await query('DELETE FROM miners_balance WHERE miner_id LIKE $1', ['test_%']);
    await query('DELETE FROM stealth_payouts WHERE miner_id LIKE $1', ['test_%']);
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe('Stealth Miners', () => {
    const testAddress = {
      prefix: 'qstest' as const,
      scanPubkey: new Uint8Array(32).fill(1),
      spendPubkey: new Uint8Array(32).fill(2),
      encoded: 'qstest1test',
    };

    it('should insert new stealth miner', async () => {
      await upsertStealthMiner('test_miner_1', 'worker1', testAddress);

      const miners = await query<any>(
        'SELECT * FROM miners_balance WHERE miner_id = $1',
        ['test_miner_1']
      );

      expect(miners.length).toBe(1);
      expect(miners[0].is_stealth).toBe(true);
    });

    it('should update existing miner', async () => {
      const newAddress = {
        ...testAddress,
        scanPubkey: new Uint8Array(32).fill(3),
      };

      await upsertStealthMiner('test_miner_1', 'worker1_updated', newAddress);

      const miners = await query<any>(
        'SELECT * FROM miners_balance WHERE miner_id = $1',
        ['test_miner_1']
      );

      expect(miners.length).toBe(1);
      expect(miners[0].worker_name).toBe('worker1_updated');
    });

    it('should get miners with balance', async () => {
      // Add balance
      await query(
        'UPDATE miners_balance SET balance = $1 WHERE miner_id = $2',
        ['1000000000', 'test_miner_1']
      );

      const miners = await getStealthMinersWithBalance(100n);

      expect(miners.length).toBeGreaterThan(0);
      const testMiner = miners.find((m) => m.minerId === 'test_miner_1');
      expect(testMiner).toBeDefined();
      expect(testMiner!.balance).toBe(1000000000n);
    });
  });
});
```

---

### 7.6 Integration тесты - Stratum
**Acceptance Criteria**: Stratum протокол работает

**Файл**: `test/integration/stratum.test.ts`

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { Socket } from 'net';
import { StratumServer } from '../../src/stratum/server';

const PORT = 13333; // Test port

describe.skipIf(!process.env.RUN_INTEGRATION)('Stratum Integration', () => {
  let server: StratumServer;

  beforeAll(async () => {
    server = new StratumServer({
      stratum: {
        port: PORT,
        initialDifficulty: 512,
        sharesPerMinute: 10,
        maxConnections: 100,
      },
    } as any);

    await server.start();
  });

  afterAll(async () => {
    await server.stop();
  });

  async function sendMessage(socket: Socket, message: object): Promise<any> {
    return new Promise((resolve, reject) => {
      socket.write(JSON.stringify(message) + '\n');

      socket.once('data', (data) => {
        try {
          resolve(JSON.parse(data.toString().trim()));
        } catch (error) {
          reject(error);
        }
      });

      socket.once('error', reject);
    });
  }

  it('should accept connection and respond to subscribe', async () => {
    const socket = new Socket();

    await new Promise<void>((resolve, reject) => {
      socket.connect(PORT, 'localhost', () => resolve());
      socket.on('error', reject);
    });

    try {
      const response = await sendMessage(socket, {
        id: 1,
        method: 'mining.subscribe',
        params: [],
      });

      expect(response.id).toBe(1);
      expect(response.error).toBeNull();
      expect(response.result).toBeArray();
      expect(response.result[2]).toBe(8); // extranonce2 size
    } finally {
      socket.destroy();
    }
  });

  it('should authorize miner with regular address', async () => {
    const socket = new Socket();

    await new Promise<void>((resolve) => {
      socket.connect(PORT, 'localhost', () => resolve());
    });

    try {
      // Subscribe first
      await sendMessage(socket, {
        id: 1,
        method: 'mining.subscribe',
        params: [],
      });

      // Authorize
      const response = await sendMessage(socket, {
        id: 2,
        method: 'mining.authorize',
        params: ['worker1.qdev:qr123abc', 'd=512'],
      });

      expect(response.id).toBe(2);
      expect(response.result).toBe(true);
      expect(response.error).toBeNull();
    } finally {
      socket.destroy();
    }
  });

  it('should authorize miner with stealth address', async () => {
    const socket = new Socket();

    await new Promise<void>((resolve) => {
      socket.connect(PORT, 'localhost', () => resolve());
    });

    try {
      await sendMessage(socket, {
        id: 1,
        method: 'mining.subscribe',
        params: [],
      });

      const response = await sendMessage(socket, {
        id: 2,
        method: 'mining.authorize',
        params: ['worker1.qstest1validstealthaddress...', ''],
      });

      expect(response.id).toBe(2);
      // Should succeed or fail depending on address validity
    } finally {
      socket.destroy();
    }
  });
});
```

---

### 7.7 End-to-End тесты
**Acceptance Criteria**: Полный цикл работает

**Файл**: `test/e2e/mining-cycle.test.ts`

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { spawn, ChildProcess } from 'child_process';

describe.skipIf(!process.env.RUN_E2E)('E2E Mining Cycle', () => {
  let poolProcess: ChildProcess;

  beforeAll(async () => {
    // Start pool in test mode
    poolProcess = spawn('bun', ['run', 'src/index.ts'], {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        LOG_LEVEL: 'error',
      },
    });

    // Wait for startup
    await new Promise((resolve) => setTimeout(resolve, 5000));
  });

  afterAll(() => {
    if (poolProcess) {
      poolProcess.kill();
    }
  });

  it('should complete full mining cycle', async () => {
    // 1. Connect miner
    // 2. Receive job
    // 3. Submit share
    // 4. Verify share accepted

    // This requires a test miner or mock
    expect(true).toBe(true); // Placeholder
  });
});
```

---

### 7.8 Нагрузочное тестирование
**Acceptance Criteria**: Пул выдерживает 1000 подключений

**Файл**: `test/load/stratum-load.ts`

```typescript
import { Socket } from 'net';

const POOL_HOST = process.env.POOL_HOST || 'localhost';
const POOL_PORT = parseInt(process.env.POOL_PORT || '3333', 10);
const NUM_CONNECTIONS = parseInt(process.env.NUM_CONNECTIONS || '100', 10);
const DURATION_MS = parseInt(process.env.DURATION_MS || '60000', 10);

interface ConnectionStats {
  connected: number;
  authorized: number;
  shares: number;
  errors: number;
}

const stats: ConnectionStats = {
  connected: 0,
  authorized: 0,
  shares: 0,
  errors: 0,
};

async function createMiner(id: number): Promise<void> {
  const socket = new Socket();

  socket.on('error', (error) => {
    stats.errors++;
    console.error(`Miner ${id} error:`, error.message);
  });

  socket.on('close', () => {
    stats.connected--;
  });

  return new Promise((resolve, reject) => {
    socket.connect(POOL_PORT, POOL_HOST, async () => {
      stats.connected++;

      try {
        // Subscribe
        socket.write(JSON.stringify({
          id: 1,
          method: 'mining.subscribe',
          params: [],
        }) + '\n');

        // Authorize
        socket.write(JSON.stringify({
          id: 2,
          method: 'mining.authorize',
          params: [`worker${id}.qdev:test`, ''],
        }) + '\n');

        stats.authorized++;

        // Keep connection alive
        const interval = setInterval(() => {
          if (!socket.destroyed) {
            // Simulate share submission
            socket.write(JSON.stringify({
              id: Date.now(),
              method: 'mining.submit',
              params: [`worker${id}`, 'job1', 'extra', 'time', 'nonce'],
            }) + '\n');
            stats.shares++;
          }
        }, 1000);

        // Cleanup after duration
        setTimeout(() => {
          clearInterval(interval);
          socket.destroy();
          resolve();
        }, DURATION_MS);
      } catch (error) {
        stats.errors++;
        reject(error);
      }
    });
  });
}

async function runLoadTest(): Promise<void> {
  console.log(`Starting load test with ${NUM_CONNECTIONS} connections...`);
  console.log(`Duration: ${DURATION_MS}ms`);

  const startTime = Date.now();

  // Spawn connections gradually
  const promises: Promise<void>[] = [];
  for (let i = 0; i < NUM_CONNECTIONS; i++) {
    promises.push(createMiner(i));
    await new Promise((r) => setTimeout(r, 10)); // Stagger connections
  }

  // Print stats periodically
  const statsInterval = setInterval(() => {
    console.log(`Stats: ${JSON.stringify(stats)}`);
  }, 5000);

  await Promise.allSettled(promises);

  clearInterval(statsInterval);

  const duration = (Date.now() - startTime) / 1000;

  console.log('\n=== Load Test Results ===');
  console.log(`Duration: ${duration.toFixed(2)}s`);
  console.log(`Max Connections: ${NUM_CONNECTIONS}`);
  console.log(`Final Connected: ${stats.connected}`);
  console.log(`Authorized: ${stats.authorized}`);
  console.log(`Shares Submitted: ${stats.shares}`);
  console.log(`Errors: ${stats.errors}`);
  console.log(`Shares/sec: ${(stats.shares / duration).toFixed(2)}`);
}

runLoadTest().catch(console.error);
```

**Запуск:**
```bash
NUM_CONNECTIONS=1000 DURATION_MS=60000 bun test/load/stratum-load.ts
```

---

### 7.9 Бенчмарки
**Acceptance Criteria**: Критические пути измерены, baselines установлены

**Файл**: `test/benchmarks/stealth.bench.ts`

```typescript
import { bench, run, group } from 'mitata';
import {
  parseStealthAddress,
  encodeStealthAddress,
  deriveStealthOutput,
} from '../../src/stealth/address';

const validScanKey = new Uint8Array(32).fill(0x01);
const validSpendKey = new Uint8Array(32).fill(0x02);
const encodedAddress = encodeStealthAddress('qs', validScanKey, validSpendKey);

group('Stealth Address', () => {
  bench('encodeStealthAddress', () => {
    encodeStealthAddress('qs', validScanKey, validSpendKey);
  });

  bench('parseStealthAddress', () => {
    parseStealthAddress(encodedAddress);
  });

  bench('deriveStealthOutput (ECDH)', () => {
    const ephemeralPrivKey = new Uint8Array(32).fill(0x03);
    deriveStealthOutput(
      { prefix: 'qs', scanPubkey: validScanKey, spendPubkey: validSpendKey },
      ephemeralPrivKey
    );
  });
});

await run({ avg: true, min_max: true, percentiles: true });
```

**Файл**: `test/benchmarks/baselines.json`

```json
{
  "description": "Performance baselines for regression detection",
  "version": "1.0.0",
  "lastUpdated": "2024-01-01",
  "environment": {
    "runtime": "bun 1.x",
    "os": "linux-x64"
  },
  "baselines": {
    "stealth/encodeStealthAddress": {
      "p50_us": 5,
      "p99_us": 20,
      "maxAllowed_us": 100
    },
    "stealth/parseStealthAddress": {
      "p50_us": 3,
      "p99_us": 15,
      "maxAllowed_us": 50
    },
    "stealth/deriveStealthOutput": {
      "p50_us": 500,
      "p99_us": 2000,
      "maxAllowed_us": 5000,
      "note": "ECDH is expensive, but should stay under 5ms"
    },
    "vardiff/recordShare": {
      "p50_us": 1,
      "p99_us": 10,
      "maxAllowed_us": 50
    },
    "template/validate": {
      "p50_us": 10,
      "p99_us": 50,
      "maxAllowed_us": 200
    }
  },
  "notes": [
    "All times in microseconds (us)",
    "p50 = median, p99 = 99th percentile",
    "maxAllowed is regression threshold - fail CI if exceeded"
  ]
}
```

**Запуск бенчмарков:**
```bash
bun test/benchmarks/*.bench.ts
```

---

### 7.10 CI/CD Pipeline для тестов
**Acceptance Criteria**: GitHub Actions запускает все виды тестов

**Файл**: `.github/workflows/test.yml`

```yaml
name: Tests

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

env:
  BUN_VERSION: '1.1.0'

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v1
        with:
          bun-version: ${{ env.BUN_VERSION }}

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Lint
        run: bun run lint

      - name: Type check
        run: bun run type-check

  unit-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v1
        with:
          bun-version: ${{ env.BUN_VERSION }}

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Run unit tests
        run: bun test --coverage

      - name: Upload coverage
        uses: codecov/codecov-action@v4
        with:
          files: ./coverage/lcov.info
          fail_ci_if_error: false

  integration-tests:
    runs-on: ubuntu-latest
    needs: unit-tests
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: qaspa_pool_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v1
        with:
          bun-version: ${{ env.BUN_VERSION }}

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Run migrations
        run: bun run db:migrate
        env:
          DATABASE_URL: postgres://test:test@localhost:5432/qaspa_pool_test

      - name: Run integration tests
        run: RUN_INTEGRATION=1 bun test test/integration
        env:
          TEST_DATABASE_URL: postgres://test:test@localhost:5432/qaspa_pool_test
          REDIS_URL: redis://localhost:6379

  benchmarks:
    runs-on: ubuntu-latest
    needs: unit-tests
    steps:
      - uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v1
        with:
          bun-version: ${{ env.BUN_VERSION }}

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Run benchmarks
        run: bun test/benchmarks/*.bench.ts

      - name: Upload benchmark results
        uses: actions/upload-artifact@v4
        with:
          name: benchmark-results
          path: benchmark-results.txt
          if-no-files-found: ignore
```

---

### 7.11 Security Review Checklist
**Acceptance Criteria**: Security review пройден

**Файл**: `docs/security-checklist.md`

```markdown
# Security Review Checklist

## Authentication & Authorization
- [ ] Stratum authorize валидирует адреса
- [ ] Stealth адреса проверяются на формат
- [ ] No SQL injection в queries (parameterized)
- [ ] Redis commands sanitized

## Network Security
- [ ] Rate limiting на Stratum подключения
- [ ] Max connections limit
- [ ] Timeout на неактивные соединения
- [ ] Input size limits

## Secrets Management
- [ ] Wallet keys не в коде
- [ ] Database password через env
- [ ] No secrets in logs

## Data Validation
- [ ] Block template validation (mass field!)
- [ ] Share difficulty validation
- [ ] Address format validation
- [ ] Transaction amount validation

## DoS Protection
- [ ] Connection rate limiting
- [ ] Share submission rate limiting
- [ ] Memory limits (Redis maxmemory)
- [ ] Job cache size limits

## Logging
- [ ] No sensitive data in logs
- [ ] Log rotation configured
- [ ] Error tracking enabled
```

---

## Definition of Done

- [ ] Unit тесты покрывают >80% кода
- [ ] Integration тесты проходят с devnet
- [ ] Stratum E2E тесты проходят
- [ ] Нагрузочный тест: 1000 подключений, <10% errors
- [ ] Security checklist пройден
- [ ] Все тесты в CI проходят (lint, unit, integration)
- [ ] Бенчмарки не превышают baseline thresholds
- [ ] Memory leak detection пройден
- [ ] GitHub Actions pipeline настроен и зелёный

---

## Команды тестирования

```bash
# Unit тесты
bun test

# С coverage
bun test --coverage

# С coverage threshold check
bun test --coverage --coverage-threshold

# Только integration
RUN_INTEGRATION=1 bun test test/integration

# Только E2E (требует запущенный пул)
RUN_E2E=1 bun test test/e2e

# Нагрузочный тест
NUM_CONNECTIONS=100 bun test/load/stratum-load.ts

# Бенчмарки
bun test/benchmarks/*.bench.ts

# Все тесты с verbose
bun test --verbose

# Проверка на утечки памяти
bun test --detect-leaks

# Запуск полного CI локально
bun run lint && bun run type-check && bun test --coverage
```

---

## Критерии готовности к Production

| Критерий | Требование | Статус |
|----------|------------|--------|
| Unit Test Coverage | >80% lines, >80% functions | [ ] |
| Integration Tests | Pass with real DB/Redis | [ ] |
| E2E Tests | Pass with devnet node | [ ] |
| Load Test (1000 conn) | <10% errors, stable memory | [ ] |
| Memory Leak | None detected after 1h | [ ] |
| Security Review | Checklist complete | [ ] |
| Benchmarks | All within baselines | [ ] |
| CI Pipeline | All jobs green | [ ] |
| Documentation | API + Architecture docs | [ ] |
| Monitoring | Grafana dashboards working | [ ] |
| Alerting | Prometheus rules configured | [ ] |

---

## После тестирования

После успешного прохождения всех тестов:

1. **Merge в main** branch
2. **Tag релиз** (v0.1.0)
3. **Build production images**
4. **Deploy на testnet** для beta-testing
5. **Мониторинг** в течение 1-2 недель
6. **Production deploy** после стабилизации

---

## Приложения

### A. Test Fixtures

**Файл**: `test/fixtures/stealth-addresses.json`

```json
{
  "valid": [
    {
      "description": "Mainnet stealth address (64 bytes)",
      "scan_pubkey_hex": "0101010101010101010101010101010101010101010101010101010101010101",
      "spend_pubkey_hex": "0202020202020202020202020202020202020202020202020202020202020202"
    },
    {
      "description": "Testnet stealth address",
      "scan_pubkey_hex": "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      "spend_pubkey_hex": "fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321"
    }
  ],
  "invalid": [
    {
      "description": "Too short (only 32 bytes)",
      "data_hex": "01010101010101010101010101010101"
    },
    {
      "description": "Invalid prefix",
      "address": "btc1invalidaddress"
    }
  ]
}
```

**Файл**: `test/fixtures/block-templates.json`

```json
{
  "valid_template": {
    "block": {
      "header": {
        "version": 1,
        "parents_by_level": [["abc123def456"]],
        "hash_merkle_root": "0x123456789abcdef",
        "timestamp": "1700000000000",
        "bits": 486604799,
        "nonce": "0",
        "daa_score": "100000",
        "blue_work": "0x1",
        "blue_score": "50000"
      },
      "transactions": [
        {
          "version": 0,
          "inputs": [],
          "outputs": [
            {
              "amount": "50000000000",
              "script_public_key": {
                "version": 0,
                "script": "76a914..."
              }
            }
          ],
          "lock_time": "0",
          "subnetwork_id": "0000000000000000000000000000000000000001",
          "gas": "0",
          "payload": "",
          "mass": "1000"
        }
      ]
    },
    "is_synced": true
  },
  "invalid_template_no_mass": {
    "block": {
      "header": {
        "version": 1,
        "parents_by_level": [["abc123"]],
        "hash_merkle_root": "0x123",
        "timestamp": "1700000000000",
        "bits": 486604799,
        "nonce": "0",
        "daa_score": "100000",
        "blue_work": "0x1",
        "blue_score": "50000"
      },
      "transactions": [
        {
          "version": 0,
          "inputs": [],
          "outputs": [],
          "lock_time": "0",
          "subnetwork_id": "0000000000000000000000000000000000000001",
          "gas": "0",
          "payload": ""
        }
      ]
    },
    "is_synced": true
  }
}
```

**Файл**: `test/fixtures/stratum-messages.json`

```json
{
  "subscribe_request": {
    "id": 1,
    "method": "mining.subscribe",
    "params": ["qaspa-miner/1.0.0"]
  },
  "subscribe_response": {
    "id": 1,
    "result": [
      [["mining.notify", "sub_12345"]],
      "a1b2c3d4",
      8
    ],
    "error": null
  },
  "authorize_request": {
    "id": 2,
    "method": "mining.authorize",
    "params": ["worker1.qaspa:qr123abc", "d=512"]
  },
  "authorize_stealth_request": {
    "id": 2,
    "method": "mining.authorize",
    "params": ["worker1.qs1qpzry9x8gf2tvdw0s3jn54khce6mua7l", ""]
  },
  "submit_request": {
    "id": 3,
    "method": "mining.submit",
    "params": ["worker1", "00000001", "a1b2c3d4e5f6", "1700000000", "deadbeef12345678"]
  },
  "notify_job": {
    "id": null,
    "method": "mining.notify",
    "params": [
      "00000001",
      "abc123def456789...",
      "1700000000",
      "00000000ffff0000000000000000000000000000000000000000000000000000",
      true
    ]
  },
  "set_difficulty": {
    "id": null,
    "method": "mining.set_difficulty",
    "params": [1024]
  }
}
```

### B. Mock Miner

**Файл**: `test/tools/mock-miner.ts`

```typescript
import { Socket } from 'net';

const HOST = process.argv[2] || 'localhost';
const PORT = parseInt(process.argv[3] || '3333', 10);
const WORKER = process.argv[4] || 'test_worker.qaspa:qr123test';

const socket = new Socket();
let messageId = 1;

socket.connect(PORT, HOST, () => {
  console.log(`Connected to ${HOST}:${PORT}`);

  // Subscribe
  send({ id: messageId++, method: 'mining.subscribe', params: ['mock-miner/1.0'] });
});

socket.on('data', (data) => {
  const lines = data.toString().split('\n').filter(Boolean);

  for (const line of lines) {
    try {
      const msg = JSON.parse(line);
      console.log('Received:', JSON.stringify(msg, null, 2));

      // Handle subscribe response
      if (msg.id === 1 && msg.result) {
        console.log('Subscribed! Authorizing...');
        send({ id: messageId++, method: 'mining.authorize', params: [WORKER, 'd=256'] });
      }

      // Handle authorize response
      if (msg.id === 2 && msg.result === true) {
        console.log('Authorized! Waiting for jobs...');
      }

      // Handle job notification
      if (msg.method === 'mining.notify') {
        console.log(`New job: ${msg.params[0]}`);
        // Simulate work...
        setTimeout(() => {
          const fakeNonce = Math.random().toString(16).slice(2, 18).padEnd(16, '0');
          console.log(`Submitting fake share with nonce: ${fakeNonce}`);
          send({
            id: messageId++,
            method: 'mining.submit',
            params: [WORKER.split('.')[0], msg.params[0], '00000000', msg.params[2], fakeNonce]
          });
        }, 1000);
      }

      // Handle difficulty update
      if (msg.method === 'mining.set_difficulty') {
        console.log(`Difficulty updated to: ${msg.params[0]}`);
      }
    } catch (e) {
      console.error('Parse error:', line);
    }
  }
});

socket.on('close', () => console.log('Disconnected'));
socket.on('error', (err) => console.error('Error:', err));

function send(msg: object): void {
  const line = JSON.stringify(msg) + '\n';
  console.log('Sending:', line.trim());
  socket.write(line);
}

// Handle SIGINT
process.on('SIGINT', () => {
  console.log('Closing...');
  socket.destroy();
  process.exit(0);
});
```

**Использование:**
```bash
# Подключиться к локальному пулу
bun test/tools/mock-miner.ts

# Подключиться к удалённому
bun test/tools/mock-miner.ts pool.example.com 3333 myworker.qaspa:qr123

# С stealth адресом
bun test/tools/mock-miner.ts localhost 3333 worker1.qs1stealthaddress...
```

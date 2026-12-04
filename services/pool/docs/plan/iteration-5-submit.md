# Iteration 5: Block Template & Submission

## Цель
Реальные `getBlockTemplate()` и `submitBlock()` через wRPC.

## SDK API

```typescript
// RpcClient methods (from rpc/core/src/wasm/message.rs)
interface RpcClient {
  // Get block template for mining
  getBlockTemplate(request: IGetBlockTemplateRequest): Promise<IGetBlockTemplateResponse>;

  // Submit mined block
  submitBlock(request: ISubmitBlockRequest): Promise<ISubmitBlockResponse>;

  // Get node info (includes isSynced!)
  getInfo(): Promise<IGetInfoResponse>;

  // Get DAG info (virtualDaaScore, etc.)
  getBlockDagInfo(): Promise<IGetBlockDagInfoResponse>;

  // Subscribe to block-added notifications
  subscribeBlockAdded(): Promise<void>;

  // Add event listener
  addEventListener(event: 'block-added', callback: (event: any) => void): void;
}

interface IGetInfoResponse {
  p2pId: string;
  mempoolSize: bigint;
  serverVersion: string;
  isUtxoIndexed: boolean;
  isSynced: boolean;  // <-- Use this for sync check!
}

// Request/Response interfaces
interface IGetBlockTemplateRequest {
  payAddress: Address | string;
  extraData?: string | Uint8Array;
}

interface IGetBlockTemplateResponse {
  block: IRawBlock;
  // NOTE: isSynced NOT exposed in TS interface!
  // Use getBlockDagInfo() for sync status check
}

interface ISubmitBlockRequest {
  block: IRawBlock;
  allowNonDAABlocks: boolean;
}

interface ISubmitBlockResponse {
  report: ISubmitBlockReport;
}

interface ISubmitBlockReport {
  type: 'success' | 'reject';
  reason?: SubmitBlockRejectReason;
}
```

## Файлы для изменения

| Файл | Изменения |
|------|-----------|
| `src/network/qaspa-adapter.ts` | getBlockTemplate, submitBlock |
| `src/pool/templates.ts` | Подписка на новые блоки |

## Шаги

### 5.1 getBlockTemplate

```typescript
// src/network/qaspa-adapter.ts

const RPC_TIMEOUT_MS = 30000;

async getBlockTemplate(payAddress: string, extraData = ''): Promise<BlockTemplate> {
  if (!this.rpcClient || !this._isConnected) {
    throw new Error('Not connected to node');
  }

  const startTime = Date.now();

  try {
    const response = await withTimeout(
      this.rpcClient.getBlockTemplate({ payAddress, extraData }),
      RPC_TIMEOUT_MS,
      'getBlockTemplate'
    );

    recordRpcLatency('getBlockTemplate', Date.now() - startTime);

    // NOTE: isSynced is not in the TypeScript interface
    // Use isReady() separately for sync status
    return {
      block: mapRpcBlockToInternal(response.block),
      timestamp: Date.now(),
    };
  } catch (error) {
    recordRpcError('getBlockTemplate');
    throw error;
  }
}

/**
 * Utility for RPC timeout
 */
async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operation: string
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${operation} timed out after ${timeoutMs}ms`)), timeoutMs)
    ),
  ]);
}
```

### 5.2 submitBlock

```typescript
// src/network/qaspa-adapter.ts

async submitBlock(block: Block): Promise<SubmitResult> {
  if (!this.rpcClient || !this._isConnected) {
    throw new Error('Not connected to node');
  }

  // CRITICAL: Validate mass field for Crescendo compatibility
  for (const tx of block.transactions) {
    if (typeof tx.mass !== 'bigint') {
      return {
        success: false,
        error: 'Transaction missing mass field - required for Crescendo',
      };
    }
  }

  const startTime = Date.now();
  const rpcBlock = mapInternalBlockToRpc(block);

  try {
    // NOTE: submitBlock expects ISubmitBlockRequest object
    const response = await withTimeout(
      this.rpcClient.submitBlock({
        block: rpcBlock,
        allowNonDAABlocks: false,  // Always false for pool
      }),
      RPC_TIMEOUT_MS,
      'submitBlock'
    );

    recordRpcLatency('submitBlock', Date.now() - startTime);

    // Response structure: { report: { type: 'success' | 'reject', reason?: ... } }
    const success = response.report.type === 'success';

    if (success) {
      poolMetrics.blocksFound.inc();
      console.log(`Block submitted successfully!`);
    } else {
      poolMetrics.blockRejections.inc();
      console.log(`Block rejected: ${response.report.reason}`);
    }

    return {
      success,
      error: response.report.reason,
    };
  } catch (error) {
    recordRpcError('submitBlock');
    throw error;
  }
}

export interface SubmitResult {
  success: boolean;
  error?: string;
}
```

### 5.3 Block Template Subscription

```typescript
// src/network/qaspa-adapter.ts

private templateSubscribers = new Set<(template: BlockTemplate) => void>();
private isTemplateSubscribed = false;

subscribeBlockTemplates(callback: (template: BlockTemplate) => void): () => void {
  this.templateSubscribers.add(callback);

  // Subscribe to new block notifications from node
  if (!this.isTemplateSubscribed && this.rpcClient) {
    this.setupTemplateSubscription();
  }

  // Return unsubscribe function
  return () => {
    this.templateSubscribers.delete(callback);
  };
}

private async setupTemplateSubscription(): Promise<void> {
  if (!this.rpcClient) return;

  try {
    // 1. First, add event listener (client-side handler)
    this.rpcClient.addEventListener('block-added', async (event: any) => {
      // Fetch new template when block added
      try {
        const template = await this.getBlockTemplate(this.poolAddress, this.extraData);
        this.notifyTemplateSubscribers(template);
      } catch (error) {
        console.error('Failed to get template on block added:', error);
      }
    });

    // 2. Then, subscribe to node notifications (server-side subscription)
    await this.rpcClient.subscribeBlockAdded();

    this.isTemplateSubscribed = true;
    console.log('Subscribed to block notifications');
  } catch (error) {
    console.error('Failed to subscribe to blocks:', error);
  }
}

private notifyTemplateSubscribers(template: BlockTemplate): void {
  for (const callback of this.templateSubscribers) {
    try {
      callback(template);
    } catch (error) {
      console.error('Template subscriber error:', error);
    }
  }
}
```

### 5.4 isReady() с проверкой синхронизации

```typescript
// src/network/qaspa-adapter.ts

async isReady(): Promise<boolean> {
  if (!this._isConnected || !this.rpcClient) return false;

  try {
    // Use getInfo() for sync status (has isSynced field)
    const info = await this.rpcClient.getInfo();

    // Node is ready when fully synced
    poolMetrics.nodeSynced.set(info.isSynced ? 1 : 0);

    // Optionally get DAA score for metrics
    if (info.isSynced) {
      const dagInfo = await this.rpcClient.getBlockDagInfo();
      poolMetrics.virtualDaaScore.set(Number(dagInfo.virtualDaaScore));
    }

    return info.isSynced;
  } catch (error) {
    console.error('Failed to check node readiness:', error);
    return false;
  }
}
```

### 5.5 Template Manager

```typescript
// src/pool/templates.ts

import type { NetworkAdapter, BlockTemplate } from '../network/types';

export type TemplateCallback = (template: BlockTemplate) => void;

export class TemplateManager {
  private currentTemplate: BlockTemplate | null = null;
  private readonly templateCallbacks = new Set<TemplateCallback>();

  constructor(
    private readonly network: NetworkAdapter,
    private readonly poolAddress: string
  ) {}

  async start(): Promise<void> {
    // Initial template fetch
    await this.refreshTemplate();

    // Subscribe to new blocks
    this.network.subscribeBlockTemplates((template) => {
      this.onNewTemplate(template);
    });
  }

  async refreshTemplate(): Promise<BlockTemplate> {
    const template = await this.network.getBlockTemplate(this.poolAddress);
    this.currentTemplate = template;
    return template;
  }

  private onNewTemplate(template: BlockTemplate): void {
    console.log(`New template received, DAA score: ${template.block.header.daaScore}`);
    this.currentTemplate = template;

    // Notify all subscribers (Stratum server uses this to broadcast new jobs)
    for (const callback of this.templateCallbacks) {
      try {
        callback(template);
      } catch (error) {
        console.error('Template callback error:', error);
      }
    }
  }

  /**
   * Subscribe to new templates
   * @returns Unsubscribe function
   */
  onTemplate(callback: TemplateCallback): () => void {
    this.templateCallbacks.add(callback);
    return () => this.templateCallbacks.delete(callback);
  }

  getCurrentTemplate(): BlockTemplate | null {
    return this.currentTemplate;
  }
}
```

## CRITICAL: Mass Field Preservation

Crescendo hardfork requires `mass` field in all transactions. This MUST be preserved through the entire flow:

1. `getBlockTemplate` → returns transactions with `mass`
2. `mapRpcBlockToInternal` → converts `mass: string` to `mass: bigint`
3. `mapInternalBlockToRpc` → converts `mass: bigint` to `mass: string`
4. `submitBlock` → validates `mass` is present

```typescript
// Validation in submitBlock
for (const tx of block.transactions) {
  if (typeof tx.mass !== 'bigint') {
    return {
      success: false,
      error: 'Transaction missing mass field - required for Crescendo',
    };
  }
}
```

## Критерии успеха

- [ ] getBlockTemplate возвращает валидный шаблон
- [ ] submitBlock успешно отправляет блок
- [ ] Mass field сохраняется во всех транзакциях
- [ ] Подписка на новые блоки работает
- [ ] Reconnect не ломает подписки
- [ ] Интеграционный тест с devnet проходит

## Тесты

```typescript
// test/network/qaspa-adapter.integration.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { QaspaNetworkAdapter } from '../../src/network/qaspa-adapter';

describe('QaspaNetworkAdapter Integration', () => {
  const adapter = new QaspaNetworkAdapter(
    process.env.QASPA_NODE_URL || 'ws://localhost:17110',
    'testnet-10'
  );

  beforeAll(async () => {
    await adapter.connect();
  });

  afterAll(async () => {
    await adapter.disconnect();
  });

  it('gets block template', async () => {
    const template = await adapter.getBlockTemplate('qaspa:test...');

    expect(template.block).toBeDefined();
    expect(template.block.header).toBeDefined();
    expect(template.block.transactions).toBeInstanceOf(Array);

    // Verify mass field is present
    for (const tx of template.block.transactions) {
      expect(typeof tx.mass).toBe('bigint');
    }
  });

  it('checks node readiness', async () => {
    const ready = await adapter.isReady();
    expect(typeof ready).toBe('boolean');
  });

  it('subscribes to new templates', async () => {
    const templates: BlockTemplate[] = [];

    const unsubscribe = adapter.subscribeBlockTemplates((template) => {
      templates.push(template);
    });

    // Wait for potential template
    await new Promise(resolve => setTimeout(resolve, 5000));

    unsubscribe();
  });
});
```

## Метрики

```typescript
// src/metrics/pool.ts

export const poolMetrics = {
  // RPC latencies
  rpcLatency: new Histogram({
    name: 'pool_rpc_latency_ms',
    help: 'RPC call latency in milliseconds',
    labelNames: ['method'],
    buckets: [10, 50, 100, 500, 1000, 5000],
  }),

  // Block stats
  blocksFound: new Counter({
    name: 'pool_blocks_found_total',
    help: 'Total blocks found by the pool',
  }),

  blockRejections: new Counter({
    name: 'pool_block_rejections_total',
    help: 'Total block rejections',
  }),

  // Node status
  nodeConnected: new Gauge({
    name: 'pool_node_connected',
    help: 'Node connection status (1=connected, 0=disconnected)',
  }),

  nodeSynced: new Gauge({
    name: 'pool_node_synced',
    help: 'Node sync status (1=synced, 0=syncing)',
  }),

  virtualDaaScore: new Gauge({
    name: 'pool_virtual_daa_score',
    help: 'Current virtual DAA score from node',
  }),
};
```

# Iteration 3: wRPC Client

## Цель
Подключение к Qaspa ноде через wRPC (WebSocket RPC) с использованием локального qaspa WASM SDK.

## SDK
- **Источник**: `/Users/belief/dev/projects/qaspa/wasm/` (v0.13.5)
- **API**: `RpcClient`, `Encoding`, `initConsolePanicHook`

## Файлы для изменения

| Файл | Изменения |
|------|-----------|
| `package.json` | + kaspa-wasm (file:), + websocket |
| `src/network/wasm-init.ts` | NEW: WASM + WebSocket инициализация |
| `src/network/qaspa-adapter.ts` | RpcClient интеграция |
| `src/network/rpc-mapper.ts` | NEW: маппинг RPC ↔ internal типов |

## Prerequisite: Сборка WASM

```bash
# Требования
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
brew install llvm  # macOS only

# Сборка
cd /Users/belief/dev/projects/qaspa/wasm
./build-node
# Результат: nodejs/kaspa/
```

## Шаги

### 3.1 Установка зависимостей

```bash
npm install websocket
```

```json
// package.json
{
  "dependencies": {
    "kaspa-wasm": "file:../../wasm/nodejs/kaspa",
    "websocket": "^1.0.34"
  }
}
```

### 3.2 Инициализация WASM

```typescript
// src/network/wasm-init.ts
import { w3cwebsocket } from 'websocket';
import { initConsolePanicHook } from 'kaspa-wasm';

let wasmInitialized = false;

export async function initWasm(): Promise<void> {
  if (wasmInitialized) return;

  // WebSocket shim для Node.js (RpcClient требует W3C WebSocket)
  (globalThis as any).WebSocket = w3cwebsocket;

  // Panic hook для отладки WASM ошибок
  initConsolePanicHook();

  wasmInitialized = true;
}
```

### 3.3 RpcClient интеграция

```typescript
// src/network/qaspa-adapter.ts
import { RpcClient, Encoding } from 'kaspa-wasm';
import { initWasm } from './wasm-init';

export class QaspaNetworkAdapter implements NetworkAdapter {
  private rpcClient: RpcClient | null = null;
  private _isConnected = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly rpcUrl: string,
    private readonly networkId: string = 'mainnet'
  ) {}

  async connect(): Promise<void> {
    await initWasm();

    this.rpcClient = new RpcClient({
      url: this.rpcUrl,
      encoding: Encoding.Borsh,
      networkId: this.networkId,
    });

    this.rpcClient.addEventListener('connect', () => {
      this._isConnected = true;
      poolMetrics.nodeConnected.set(1);
      console.log(`Connected to Qaspa node: ${this.rpcUrl}`);
    });

    this.rpcClient.addEventListener('disconnect', () => {
      this._isConnected = false;
      poolMetrics.nodeConnected.set(0);
      console.log('Disconnected from Qaspa node');
      this.scheduleReconnect();
    });

    await this.rpcClient.connect();
  }

  async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.rpcClient) {
      await this.rpcClient.disconnect();
      this.rpcClient = null;
    }
    this._isConnected = false;
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        await this.connect();
      } catch (err) {
        console.error('Reconnect failed:', err);
        this.scheduleReconnect();
      }
    }, 5000);
  }

  get isConnected(): boolean {
    return this._isConnected;
  }
}
```

### 3.4 Маппинг типов (RPC ↔ Internal)

RPC использует строки для bigint, internal использует BigInt:

```typescript
// src/network/rpc-mapper.ts

import type { Block, Transaction, BlockHeader } from '../types';

interface RpcBlockHeader {
  version: number;
  parents: Array<{ parentHashes: string[] }>;
  hashMerkleRoot: string;
  acceptedIdMerkleRoot: string;
  utxoCommitment: string;
  timestamp: string;  // RPC returns string
  bits: number;
  nonce: string;      // RPC returns string
  daaScore: string;   // RPC returns string
  blueWork: string;
  blueScore: string;
  pruningPoint: string;
}

interface RpcTransaction {
  version: number;
  inputs: Array<{
    previousOutpoint: { transactionId: string; index: number };
    signatureScript: string;
    sequence: string;
    sigOpCount: number;
  }>;
  outputs: Array<{
    value: string;
    scriptPublicKey: { script: string; version: number };
  }>;
  lockTime: string;
  subnetworkId: string;
  gas: string;
  payload: string;
  mass: string;  // CRITICAL for Crescendo
}

interface RpcBlock {
  header: RpcBlockHeader;
  transactions: RpcTransaction[];
}

export function mapRpcBlockToInternal(rpc: RpcBlock): Block {
  return {
    header: {
      version: rpc.header.version,
      parentsByLevel: rpc.header.parents.map(p => p.parentHashes),
      hashMerkleRoot: rpc.header.hashMerkleRoot,
      acceptedIdMerkleRoot: rpc.header.acceptedIdMerkleRoot,
      utxoCommitment: rpc.header.utxoCommitment,
      timestamp: BigInt(rpc.header.timestamp),
      bits: rpc.header.bits,
      nonce: BigInt(rpc.header.nonce),
      daaScore: BigInt(rpc.header.daaScore),
      blueWork: BigInt(rpc.header.blueWork),
      blueScore: BigInt(rpc.header.blueScore),
      pruningPoint: rpc.header.pruningPoint,
    },
    transactions: rpc.transactions.map(mapRpcTransactionToInternal),
  };
}

function mapRpcTransactionToInternal(rpc: RpcTransaction): Transaction {
  return {
    version: rpc.version,
    inputs: rpc.inputs.map(input => ({
      previousOutpoint: {
        transactionId: input.previousOutpoint.transactionId,
        index: input.previousOutpoint.index,
      },
      signatureScript: input.signatureScript,
      sequence: BigInt(input.sequence),
      sigOpCount: input.sigOpCount,
    })),
    outputs: rpc.outputs.map(output => ({
      value: BigInt(output.value),
      scriptPublicKey: {
        script: output.scriptPublicKey.script,
        version: output.scriptPublicKey.version,
      },
    })),
    lockTime: BigInt(rpc.lockTime),
    subnetworkId: rpc.subnetworkId,
    gas: BigInt(rpc.gas),
    payload: rpc.payload,
    mass: BigInt(rpc.mass),  // CRITICAL: Preserve mass for Crescendo
  };
}

export function mapInternalBlockToRpc(block: Block): RpcBlock {
  return {
    header: {
      version: block.header.version,
      parents: block.header.parentsByLevel.map(hashes => ({ parentHashes: hashes })),
      hashMerkleRoot: block.header.hashMerkleRoot,
      acceptedIdMerkleRoot: block.header.acceptedIdMerkleRoot,
      utxoCommitment: block.header.utxoCommitment,
      timestamp: block.header.timestamp.toString(),
      bits: block.header.bits,
      nonce: block.header.nonce.toString(),
      daaScore: block.header.daaScore.toString(),
      blueWork: block.header.blueWork.toString(),
      blueScore: block.header.blueScore.toString(),
      pruningPoint: block.header.pruningPoint,
    },
    transactions: block.transactions.map(tx => ({
      version: tx.version,
      inputs: tx.inputs.map(input => ({
        previousOutpoint: {
          transactionId: input.previousOutpoint.transactionId,
          index: input.previousOutpoint.index,
        },
        signatureScript: input.signatureScript,
        sequence: input.sequence.toString(),
        sigOpCount: input.sigOpCount,
      })),
      outputs: tx.outputs.map(output => ({
        value: output.value.toString(),
        scriptPublicKey: {
          script: output.scriptPublicKey.script,
          version: output.scriptPublicKey.version,
        },
      })),
      lockTime: tx.lockTime.toString(),
      subnetworkId: tx.subnetworkId,
      gas: tx.gas.toString(),
      payload: tx.payload,
      mass: tx.mass.toString(),
    })),
  };
}
```

## Критерии успеха

- [ ] Подключение к devnet ноде работает
- [ ] Reconnect при disconnect
- [ ] Метрики nodeConnected обновляются
- [ ] Типы корректно маппятся

## Тесты

```typescript
// test/network/qaspa-adapter.test.ts
describe('QaspaNetworkAdapter', () => {
  it('connects to node', async () => {
    const adapter = new QaspaNetworkAdapter('ws://localhost:17110');
    await adapter.connect();
    expect(adapter.isConnected).toBe(true);
    await adapter.disconnect();
  });

  it('reconnects on disconnect', async () => {
    // ...
  });
});
```

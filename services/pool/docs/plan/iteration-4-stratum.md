# Iteration 4: Stratum Protocol

## Цель
Реализовать Stratum сервер для подключения майнеров (ASIC/GPU) с поддержкой variable difficulty.

## Scope
- TCP Stratum сервер
- Stratum протокол (mining.subscribe, mining.authorize, mining.submit)
- Variable difficulty (vardiff)
- Job distribution
- Share validation

## Prerequisites
- [x] Iteration 0-3 завершены
- [x] Block templates доступны
- [ ] Понимание Stratum протокола

---

## Задачи

### 4.1 Stratum Server Base
**Acceptance Criteria**: TCP сервер принимает подключения

**Файл**: `src/stratum/server.ts`

```typescript
import { createServer, Socket } from 'net';
import { EventEmitter } from 'events';
import type { Config } from '../config';
import logger from '../utils/logger';
import { StratumConnection } from './connection';

export class StratumServer extends EventEmitter {
  private server: ReturnType<typeof createServer> | null = null;
  private connections = new Map<string, StratumConnection>();
  private connectionIdCounter = 0;

  constructor(private readonly config: Config) {
    super();
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server = createServer((socket) => {
        this.handleConnection(socket);
      });

      this.server.on('error', (error) => {
        logger.error({ error }, 'Stratum server error');
        reject(error);
      });

      this.server.listen(this.config.stratum.port, () => {
        logger.info(
          { port: this.config.stratum.port },
          'Stratum server started'
        );
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    // Close all connections
    for (const connection of this.connections.values()) {
      connection.close();
    }
    this.connections.clear();

    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => resolve());
      } else {
        resolve();
      }
    });
  }

  private handleConnection(socket: Socket): void {
    const connectionId = `conn_${++this.connectionIdCounter}`;
    const remoteAddress = socket.remoteAddress || 'unknown';

    logger.debug({ connectionId, remoteAddress }, 'New miner connection');

    // Check max connections
    if (this.connections.size >= this.config.stratum.maxConnections) {
      logger.warn({ connectionId }, 'Max connections reached, rejecting');
      socket.destroy();
      return;
    }

    const connection = new StratumConnection(
      connectionId,
      socket,
      this.config,
      {
        onSubscribe: (conn) => this.emit('subscribe', conn),
        onAuthorize: (conn, worker, address) =>
          this.emit('authorize', conn, worker, address),
        onSubmit: (conn, params) => this.emit('submit', conn, params),
        onDisconnect: (conn) => {
          this.connections.delete(conn.id);
          this.emit('disconnect', conn);
        },
      }
    );

    this.connections.set(connectionId, connection);
  }

  /**
   * Broadcast new job to all authorized miners
   */
  broadcastJob(job: StratumJob): void {
    for (const connection of this.connections.values()) {
      if (connection.isAuthorized) {
        connection.sendJob(job);
      }
    }
  }

  /**
   * Get connection stats
   */
  getStats(): StratumStats {
    let authorized = 0;
    let totalHashrate = 0;

    for (const connection of this.connections.values()) {
      if (connection.isAuthorized) {
        authorized++;
        totalHashrate += connection.estimatedHashrate;
      }
    }

    return {
      totalConnections: this.connections.size,
      authorizedMiners: authorized,
      estimatedHashrate: totalHashrate,
    };
  }
}

export interface StratumJob {
  jobId: string;
  headerHash: string;
  timestamp: bigint;
  target: string;
  cleanJobs: boolean;
}

export interface StratumStats {
  totalConnections: number;
  authorizedMiners: number;
  estimatedHashrate: number;
}
```

---

### 4.2 Stratum Connection Handler
**Acceptance Criteria**: Обработка Stratum сообщений

**Файл**: `src/stratum/connection.ts`

```typescript
import { Socket } from 'net';
import { EventEmitter } from 'events';
import type { Config } from '../config';
import logger from '../utils/logger';
import type { StratumJob } from './server';
import { VariableDifficulty } from './vardiff';
import {
  parseStealthAddress,
  isStealthAddress,
  type StealthAddress
} from '../stealth/address';

export class StratumConnection extends EventEmitter {
  readonly id: string;
  private socket: Socket;
  private buffer = '';

  // Miner state
  isSubscribed = false;
  isAuthorized = false;
  workerName: string | null = null;
  payoutAddress: string | null = null;
  stealthAddress: StealthAddress | null = null;

  // Difficulty
  private vardiff: VariableDifficulty;
  difficulty: number;

  // Stats
  sharesSubmitted = 0;
  sharesAccepted = 0;
  lastShareTime = 0;
  estimatedHashrate = 0;

  private callbacks: ConnectionCallbacks;

  constructor(
    id: string,
    socket: Socket,
    config: Config,
    callbacks: ConnectionCallbacks
  ) {
    super();
    this.id = id;
    this.socket = socket;
    this.callbacks = callbacks;
    this.difficulty = config.stratum.initialDifficulty;

    this.vardiff = new VariableDifficulty({
      initialDifficulty: config.stratum.initialDifficulty,
      targetSharesPerMinute: config.stratum.sharesPerMinute,
      minDifficulty: 64,
      maxDifficulty: 65536,
    });

    this.setupSocket();
  }

  private setupSocket(): void {
    this.socket.on('data', (data) => {
      this.buffer += data.toString();
      this.processBuffer();
    });

    this.socket.on('close', () => {
      logger.debug({ connectionId: this.id }, 'Connection closed');
      this.callbacks.onDisconnect(this);
    });

    this.socket.on('error', (error) => {
      logger.error({ connectionId: this.id, error }, 'Socket error');
    });
  }

  private processBuffer(): void {
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.trim()) {
        this.handleMessage(line.trim());
      }
    }
  }

  private handleMessage(line: string): void {
    try {
      const message = JSON.parse(line) as StratumMessage;

      switch (message.method) {
        case 'mining.subscribe':
          this.handleSubscribe(message);
          break;
        case 'mining.authorize':
          this.handleAuthorize(message);
          break;
        case 'mining.submit':
          this.handleSubmit(message);
          break;
        case 'mining.extranonce.subscribe':
          // Acknowledge but don't implement
          this.sendResponse(message.id, true);
          break;
        default:
          logger.warn({ method: message.method }, 'Unknown Stratum method');
      }
    } catch (error) {
      logger.error({ error, line }, 'Failed to parse Stratum message');
    }
  }

  private handleSubscribe(message: StratumMessage): void {
    this.isSubscribed = true;

    // Response: [subscription_id, extranonce1, extranonce2_size]
    const subscriptionId = `${this.id}_${Date.now()}`;
    const extranonce1 = this.generateExtranonce1();
    const extranonce2Size = 8;

    this.sendResponse(message.id, [
      [['mining.notify', subscriptionId]],
      extranonce1,
      extranonce2Size,
    ]);

    logger.debug({ connectionId: this.id }, 'Miner subscribed');
    this.callbacks.onSubscribe(this);
  }

  private handleAuthorize(message: StratumMessage): void {
    const [workerString, password] = message.params as [string, string];

    // Parse worker string: worker_name.address or worker_name.stealth_address
    const { workerName, address, stealthAddress } = this.parseWorkerString(workerString);

    // Parse difficulty from password (format: d=2048)
    const customDifficulty = this.parseDifficultyFromPassword(password);
    if (customDifficulty) {
      this.difficulty = customDifficulty;
    }

    this.workerName = workerName;
    this.payoutAddress = address;
    this.stealthAddress = stealthAddress;
    this.isAuthorized = true;

    this.sendResponse(message.id, true);

    logger.info({
      connectionId: this.id,
      workerName,
      address,
      isStealth: !!stealthAddress,
      difficulty: this.difficulty,
    }, 'Miner authorized');

    this.callbacks.onAuthorize(this, workerName, address);
  }

  private handleSubmit(message: StratumMessage): void {
    if (!this.isAuthorized) {
      this.sendError(message.id, 24, 'Unauthorized');
      return;
    }

    this.sharesSubmitted++;
    this.lastShareTime = Date.now();

    // Update vardiff
    const newDifficulty = this.vardiff.recordShare();
    if (newDifficulty !== this.difficulty) {
      this.difficulty = newDifficulty;
      this.sendDifficultyUpdate(newDifficulty);
    }

    // Emit submit event for validation
    this.callbacks.onSubmit(this, message.params);
  }

  /**
   * Parse worker string to extract name, address, and stealth
   * Format: worker.qaspa:address or worker.qs1stealthaddress
   */
  private parseWorkerString(workerString: string): {
    workerName: string;
    address: string;
    stealthAddress: StealthAddress | null;
  } {
    const parts = workerString.split('.');

    if (parts.length === 1) {
      return { workerName: parts[0], address: '', stealthAddress: null };
    }

    const workerName = parts[0];
    const addressPart = parts.slice(1).join('.');

    // Check if stealth address
    if (isStealthAddress(addressPart)) {
      return {
        workerName,
        address: addressPart,
        stealthAddress: this.tryParseStealthAddress(addressPart),
      };
    }

    return {
      workerName,
      address: addressPart,
      stealthAddress: null,
    };
  }

  private tryParseStealthAddress(address: string): StealthAddress | null {
    try {
      return parseStealthAddress(address);
    } catch {
      return null;
    }
  }

  private parseDifficultyFromPassword(password: string): number | null {
    const match = password.match(/d=(\d+)/);
    if (match) {
      const diff = parseInt(match[1], 10);
      if (diff >= 64 && diff <= 65536) {
        return diff;
      }
    }
    return null;
  }

  private generateExtranonce1(): string {
    // 4 bytes hex
    return Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  }

  /**
   * Send job to miner
   */
  sendJob(job: StratumJob): void {
    this.sendNotification('mining.notify', [
      job.jobId,
      job.headerHash,
      job.timestamp.toString(),
      job.target,
      job.cleanJobs,
    ]);
  }

  /**
   * Send difficulty update
   */
  sendDifficultyUpdate(difficulty: number): void {
    this.sendNotification('mining.set_difficulty', [difficulty]);
  }

  /**
   * Accept a share
   */
  acceptShare(): void {
    this.sharesAccepted++;
    this.estimatedHashrate = this.vardiff.getEstimatedHashrate();
  }

  /**
   * Close connection
   */
  close(): void {
    this.socket.destroy();
  }

  // Send methods
  private sendResponse(id: number | string, result: any): void {
    this.send({ id, result, error: null });
  }

  private sendError(id: number | string, code: number, message: string): void {
    this.send({ id, result: null, error: [code, message, null] });
  }

  private sendNotification(method: string, params: any[]): void {
    this.send({ id: null, method, params });
  }

  private send(message: object): void {
    if (!this.socket.destroyed) {
      this.socket.write(JSON.stringify(message) + '\n');
    }
  }
}

interface StratumMessage {
  id: number | string;
  method: string;
  params: any[];
}

interface ConnectionCallbacks {
  onSubscribe: (conn: StratumConnection) => void;
  onAuthorize: (conn: StratumConnection, worker: string, address: string) => void;
  onSubmit: (conn: StratumConnection, params: any[]) => void;
  onDisconnect: (conn: StratumConnection) => void;
}

// StealthAddress импортируется из '../stealth/address'
```

---

### 4.3 Variable Difficulty (Vardiff)
**Acceptance Criteria**: Difficulty подстраивается под hashrate майнера

**Файл**: `src/stratum/vardiff.ts`

```typescript
export interface VardiffOptions {
  initialDifficulty: number;
  targetSharesPerMinute: number;
  minDifficulty: number;
  maxDifficulty: number;
  variancePercent?: number;
  retargetInterval?: number;
}

export class VariableDifficulty {
  private difficulty: number;
  private shareTimes: number[] = [];
  private readonly options: Required<VardiffOptions>;

  constructor(options: VardiffOptions) {
    this.options = {
      variancePercent: 30,
      retargetInterval: 60000, // 1 minute
      ...options,
    };
    this.difficulty = options.initialDifficulty;
  }

  /**
   * Record a share and potentially adjust difficulty
   * @returns New difficulty if changed, current difficulty otherwise
   */
  recordShare(): number {
    const now = Date.now();
    this.shareTimes.push(now);

    // Keep only last 2 minutes of shares
    const cutoff = now - 120000;
    this.shareTimes = this.shareTimes.filter((t) => t > cutoff);

    // Need at least 5 shares to calculate
    if (this.shareTimes.length < 5) {
      return this.difficulty;
    }

    // Calculate shares per minute
    const oldestShare = this.shareTimes[0];
    const timeSpan = (now - oldestShare) / 60000; // minutes
    const sharesPerMinute = this.shareTimes.length / timeSpan;

    // Calculate target range with variance
    const targetMin = this.options.targetSharesPerMinute *
      (1 - this.options.variancePercent / 100);
    const targetMax = this.options.targetSharesPerMinute *
      (1 + this.options.variancePercent / 100);

    // Adjust if outside range
    if (sharesPerMinute > targetMax) {
      // Too many shares, increase difficulty
      const factor = sharesPerMinute / this.options.targetSharesPerMinute;
      this.difficulty = this.clampDifficulty(this.difficulty * factor);
    } else if (sharesPerMinute < targetMin) {
      // Too few shares, decrease difficulty
      const factor = this.options.targetSharesPerMinute / sharesPerMinute;
      this.difficulty = this.clampDifficulty(this.difficulty / factor);
    }

    return this.difficulty;
  }

  /**
   * Get estimated hashrate based on current difficulty and share rate
   */
  getEstimatedHashrate(): number {
    if (this.shareTimes.length < 2) {
      return 0;
    }

    const now = Date.now();
    const oldestShare = this.shareTimes[0];
    const timeSpan = (now - oldestShare) / 1000; // seconds
    const sharesPerSecond = this.shareTimes.length / timeSpan;

    // Hashrate = difficulty * shares_per_second
    return this.difficulty * sharesPerSecond;
  }

  private clampDifficulty(diff: number): number {
    return Math.max(
      this.options.minDifficulty,
      Math.min(this.options.maxDifficulty, Math.round(diff))
    );
  }
}
```

---

### 4.4 Share Validation
**Acceptance Criteria**: Share валидируется против target

**Файл**: `src/stratum/shares.ts`

```typescript
import { pow_hash } from 'kaspa-wasm'; // PoW хеширование
import logger from '../utils/logger';

export interface ShareSubmission {
  jobId: string;
  nonce: string;
  extranonce2: string;
  timestamp: string;
}

export interface ShareResult {
  valid: boolean;
  isBlock: boolean;
  hash?: string;
  error?: string;
}

export class ShareValidator {
  private jobCache = new Map<string, JobInfo>();

  /**
   * Register a job for validation
   */
  registerJob(jobId: string, info: JobInfo): void {
    this.jobCache.set(jobId, info);

    // Cleanup old jobs (keep last 100)
    if (this.jobCache.size > 100) {
      const oldestKey = this.jobCache.keys().next().value;
      this.jobCache.delete(oldestKey);
    }
  }

  /**
   * Validate a share submission
   */
  validateShare(
    submission: ShareSubmission,
    minerDifficulty: number
  ): ShareResult {
    // Get job info
    const job = this.jobCache.get(submission.jobId);
    if (!job) {
      return { valid: false, isBlock: false, error: 'Job not found' };
    }

    // Check if job is stale
    if (job.isStale) {
      return { valid: false, isBlock: false, error: 'Stale share' };
    }

    // Construct header with nonce
    const header = this.constructHeader(job, submission);

    // Calculate PoW hash
    const hash = this.calculatePowHash(header);
    const hashValue = this.hashToTarget(hash);

    // Check against miner's difficulty
    const minerTarget = this.difficultyToTarget(minerDifficulty);
    if (hashValue > minerTarget) {
      return { valid: false, isBlock: false, error: 'Hash above target' };
    }

    // Check if it's a valid block
    const networkTarget = this.bitsToTarget(job.bits);
    const isBlock = hashValue <= networkTarget;

    logger.debug({
      jobId: submission.jobId,
      isBlock,
      hashValue: hashValue.toString(16),
    }, 'Share validated');

    return {
      valid: true,
      isBlock,
      hash: hash.toString('hex'),
    };
  }

  /**
   * Mark job as stale (new block found)
   */
  markStale(jobId: string): void {
    const job = this.jobCache.get(jobId);
    if (job) {
      job.isStale = true;
    }
  }

  /**
   * Mark all jobs as stale
   */
  markAllStale(): void {
    for (const job of this.jobCache.values()) {
      job.isStale = true;
    }
  }

  private constructHeader(job: JobInfo, submission: ShareSubmission): Buffer {
    // TODO: Implement proper header construction
    // This is simplified - real implementation needs WASM
    const header = Buffer.alloc(64);
    // ... fill header fields ...
    return header;
  }

  private calculatePowHash(header: Buffer): Buffer {
    // Use kHeavyHash from WASM
    // TODO: Call WASM pow_hash function
    return Buffer.alloc(32);
  }

  private hashToTarget(hash: Buffer): bigint {
    // Convert hash to numeric value for comparison
    return BigInt('0x' + hash.toString('hex'));
  }

  private difficultyToTarget(difficulty: number): bigint {
    // Target = max_target / difficulty
    const maxTarget = (1n << 256n) - 1n;
    return maxTarget / BigInt(Math.floor(difficulty));
  }

  private bitsToTarget(bits: number): bigint {
    // Decode compact target format
    const exponent = bits >> 24;
    const mantissa = bits & 0x007fffff;
    return BigInt(mantissa) << BigInt(8 * (exponent - 3));
  }
}

interface JobInfo {
  headerHash: string;
  bits: number;
  timestamp: bigint;
  isStale: boolean;
}
```

---

### 4.5 Job Manager
**Acceptance Criteria**: Jobs создаются из templates и рассылаются майнерам

**Файл**: `src/stratum/jobs.ts`

```typescript
import { EventEmitter } from 'events';
import type { BlockTemplate } from '../network/types';
import type { StratumJob } from './server';
import { ShareValidator } from './shares';
import logger from '../utils/logger';

export class JobManager extends EventEmitter {
  private currentJobId = 0;
  private currentJob: StratumJob | null = null;
  private shareValidator: ShareValidator;

  constructor() {
    super();
    this.shareValidator = new ShareValidator();
  }

  /**
   * Create new job from block template
   */
  createJob(template: BlockTemplate, cleanJobs = true): StratumJob {
    // Mark old jobs as stale
    if (cleanJobs) {
      this.shareValidator.markAllStale();
    }

    const jobId = (++this.currentJobId).toString(16).padStart(8, '0');

    // Extract header hash and target
    const headerHash = template.block.header.hashMerkleRoot;
    const target = this.bitsToTargetHex(template.block.header.bits);

    const job: StratumJob = {
      jobId,
      headerHash,
      timestamp: template.block.header.timestamp,
      target,
      cleanJobs,
    };

    // Register for validation
    this.shareValidator.registerJob(jobId, {
      headerHash,
      bits: template.block.header.bits,
      timestamp: template.block.header.timestamp,
      isStale: false,
    });

    this.currentJob = job;

    logger.debug({
      jobId,
      daaScore: template.block.header.daaScore.toString(),
    }, 'New job created');

    return job;
  }

  /**
   * Get current job
   */
  getCurrentJob(): StratumJob | null {
    return this.currentJob;
  }

  /**
   * Get share validator
   */
  getShareValidator(): ShareValidator {
    return this.shareValidator;
  }

  private bitsToTargetHex(bits: number): string {
    const exponent = bits >> 24;
    const mantissa = bits & 0x007fffff;
    const target = BigInt(mantissa) << BigInt(8 * (exponent - 3));
    return target.toString(16).padStart(64, '0');
  }
}
```

---

### 4.6 Rate Limiting и Ban List
**Acceptance Criteria**: Защита от спама и атак

**Файл**: `src/stratum/protection.ts`

```typescript
import logger from '../utils/logger';

export interface RateLimitConfig {
  maxSharesPerSecond: number;
  maxInvalidSharesPercent: number;
  banDurationMs: number;
  cleanupIntervalMs: number;
}

const DEFAULT_CONFIG: RateLimitConfig = {
  maxSharesPerSecond: 10,
  maxInvalidSharesPercent: 50,
  banDurationMs: 600000, // 10 minutes
  cleanupIntervalMs: 60000, // 1 minute
};

export class ConnectionProtection {
  private shareHistory = new Map<string, ShareHistory>();
  private banList = new Map<string, BanEntry>();
  private config: RateLimitConfig;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(config: Partial<RateLimitConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  start(): void {
    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupIntervalMs);
  }

  stop(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * Check if IP is banned
   */
  isBanned(ip: string): boolean {
    const ban = this.banList.get(ip);
    if (!ban) return false;

    if (Date.now() > ban.expiresAt) {
      this.banList.delete(ip);
      logger.info({ ip }, 'Ban expired');
      return false;
    }

    return true;
  }

  /**
   * Get ban info
   */
  getBanInfo(ip: string): BanEntry | null {
    return this.banList.get(ip) || null;
  }

  /**
   * Manually ban an IP
   */
  ban(ip: string, reason: string, durationMs?: number): void {
    const duration = durationMs || this.config.banDurationMs;
    this.banList.set(ip, {
      ip,
      reason,
      bannedAt: Date.now(),
      expiresAt: Date.now() + duration,
    });
    logger.warn({ ip, reason, durationMs: duration }, 'IP banned');
  }

  /**
   * Unban an IP
   */
  unban(ip: string): boolean {
    const existed = this.banList.delete(ip);
    if (existed) {
      logger.info({ ip }, 'IP unbanned');
    }
    return existed;
  }

  /**
   * Record a share submission and check rate limits
   * @returns Error message if rate limited, null if OK
   */
  recordShare(connectionId: string, ip: string, isValid: boolean): string | null {
    // Check if already banned
    if (this.isBanned(ip)) {
      return 'IP is banned';
    }

    const now = Date.now();
    let history = this.shareHistory.get(connectionId);

    if (!history) {
      history = {
        connectionId,
        ip,
        shares: [],
        invalidShares: 0,
        totalShares: 0,
      };
      this.shareHistory.set(connectionId, history);
    }

    // Add share timestamp
    history.shares.push(now);
    history.totalShares++;
    if (!isValid) {
      history.invalidShares++;
    }

    // Remove shares older than 1 second
    const oneSecondAgo = now - 1000;
    history.shares = history.shares.filter((t) => t > oneSecondAgo);

    // Check rate limit
    if (history.shares.length > this.config.maxSharesPerSecond) {
      this.ban(ip, 'Rate limit exceeded');
      return 'Rate limit exceeded';
    }

    // Check invalid share ratio (need at least 10 shares)
    if (history.totalShares >= 10) {
      const invalidPercent = (history.invalidShares / history.totalShares) * 100;
      if (invalidPercent > this.config.maxInvalidSharesPercent) {
        this.ban(ip, `Too many invalid shares (${invalidPercent.toFixed(1)}%)`);
        return 'Too many invalid shares';
      }
    }

    return null;
  }

  /**
   * Remove connection from tracking
   */
  removeConnection(connectionId: string): void {
    this.shareHistory.delete(connectionId);
  }

  /**
   * Get protection stats
   */
  getStats(): ProtectionStats {
    return {
      trackedConnections: this.shareHistory.size,
      bannedIPs: this.banList.size,
      bans: Array.from(this.banList.values()),
    };
  }

  private cleanup(): void {
    const now = Date.now();

    // Remove expired bans
    for (const [ip, ban] of this.banList.entries()) {
      if (now > ban.expiresAt) {
        this.banList.delete(ip);
        logger.debug({ ip }, 'Ban expired, removed');
      }
    }

    // Reset share history for old connections
    const fiveMinutesAgo = now - 300000;
    for (const [connId, history] of this.shareHistory.entries()) {
      const lastShare = history.shares[history.shares.length - 1];
      if (!lastShare || lastShare < fiveMinutesAgo) {
        this.shareHistory.delete(connId);
      }
    }
  }
}

interface ShareHistory {
  connectionId: string;
  ip: string;
  shares: number[];
  invalidShares: number;
  totalShares: number;
}

interface BanEntry {
  ip: string;
  reason: string;
  bannedAt: number;
  expiresAt: number;
}

interface ProtectionStats {
  trackedConnections: number;
  bannedIPs: number;
  bans: BanEntry[];
}
```

**Интеграция в StratumServer**:

```typescript
// src/stratum/server.ts - добавления
import { ConnectionProtection } from './protection';

export class StratumServer extends EventEmitter {
  private protection: ConnectionProtection;

  constructor(private readonly config: Config) {
    super();
    this.protection = new ConnectionProtection({
      maxSharesPerSecond: config.stratum.maxSharesPerSecond || 10,
      maxInvalidSharesPercent: config.stratum.maxInvalidSharesPercent || 50,
      banDurationMs: config.stratum.banDurationMs || 600000,
    });
  }

  async start(): Promise<void> {
    this.protection.start();
    // ... existing code ...
  }

  async stop(): Promise<void> {
    this.protection.stop();
    // ... existing code ...
  }

  private handleConnection(socket: Socket): void {
    const remoteAddress = socket.remoteAddress || 'unknown';

    // Check if banned
    if (this.protection.isBanned(remoteAddress)) {
      logger.warn({ ip: remoteAddress }, 'Rejected connection from banned IP');
      socket.destroy();
      return;
    }

    // ... existing connection handling ...
  }

  /**
   * Record share for rate limiting
   */
  recordShare(connectionId: string, ip: string, isValid: boolean): string | null {
    return this.protection.recordShare(connectionId, ip, isValid);
  }

  /**
   * Get protection stats
   */
  getProtectionStats(): ProtectionStats {
    return this.protection.getStats();
  }

  /**
   * Manually ban an IP
   */
  banIP(ip: string, reason: string): void {
    this.protection.ban(ip, reason);

    // Disconnect all connections from this IP
    for (const connection of this.connections.values()) {
      if (connection.remoteAddress === ip) {
        connection.close();
      }
    }
  }
}
```

---

### 4.7 Интеграция Stratum в main
**Acceptance Criteria**: Stratum сервер запускается с пулом

```typescript
// src/index.ts - additions
import { StratumServer } from './stratum/server';
import { JobManager } from './stratum/jobs';

// ... after template manager ...

// Initialize Stratum
const jobManager = new JobManager();
const stratumServer = new StratumServer(config);

// Create job when template updates
templateManager.subscribe((template) => {
  const job = jobManager.createJob(template, true);
  stratumServer.broadcastJob(job);
});

// Handle share submissions
stratumServer.on('submit', async (connection, params) => {
  const result = jobManager.getShareValidator().validateShare(
    {
      jobId: params[1],
      nonce: params[4],
      extranonce2: params[3],
      timestamp: params[2],
    },
    connection.difficulty
  );

  if (result.valid) {
    connection.acceptShare();

    if (result.isBlock) {
      // Submit block to network
      const template = templateManager.getCurrentTemplate();
      if (template) {
        await blockSubmitter.submitBlock(template.block, connection.workerName!);
      }
    }
  }
});

await stratumServer.start();
```

---

## Definition of Done

- [ ] Stratum сервер принимает TCP подключения
- [ ] mining.subscribe работает
- [ ] mining.authorize с парсингом worker.address
- [ ] mining.submit валидирует shares
- [ ] Variable difficulty подстраивается
- [ ] Jobs рассылаются при новых templates
- [ ] Stealth адреса парсятся из worker string
- [ ] Rate limiting: max shares per second
- [ ] Ban list: auto-ban при нарушении лимитов
- [ ] Ban list: auto-cleanup истёкших банов
- [ ] Логи показывают статистику майнеров и банов

---

## Тестирование

```bash
# Запустить пул
bun run dev

# Подключиться тестовым майнером (например cpuminer)
# или использовать telnet для ручного тестирования:
telnet localhost 3333

# Отправить subscribe
{"id":1,"method":"mining.subscribe","params":[]}

# Отправить authorize
{"id":2,"method":"mining.authorize","params":["worker1.qaspa:qr123...","d=512"]}
```

---

## Следующая итерация
После завершения → [Iteration 5: Stealth Addresses](./iteration-5-stealth.md)

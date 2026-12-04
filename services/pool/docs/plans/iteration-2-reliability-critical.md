# Iteration 2: Reliability Critical (~9h)

**Цель:** Устранить риски потери денег и критические reliability проблемы.

**ВАЖНО:** Все изменения должны соответствовать DDD архитектуре проекта!

---

## Задачи

### 2.1 Private Key Encryption (~4h)

**Проблема:** `throw new Error('Private key file loading not yet implemented')` в `kaspa-wallet.adapter.ts:467`

**Новый файл:** `src/wallet/infrastructure/key-encryption.ts`

```typescript
/**
 * Key Encryption
 *
 * AES-256-GCM encryption with PBKDF2 key derivation for wallet private keys.
 */

import { createCipheriv, createDecipheriv, randomBytes, pbkdf2Sync } from 'crypto';
import { promises as fs } from 'fs';
import logger from '../../utils/logger';

// =============================================================================
// TYPES
// =============================================================================

interface EncryptedKeyFile {
  version: 1;
  algorithm: 'aes-256-gcm';
  kdf: 'pbkdf2';
  kdfParams: {
    iterations: number;
    salt: string; // hex
  };
  cipher: {
    iv: string; // hex
    tag: string; // hex
    ciphertext: string; // hex
  };
}

// =============================================================================
// CONSTANTS
// =============================================================================

const KDF_ITERATIONS = 100000;
const ALGORITHM = 'aes-256-gcm';
const SUPPORTED_VERSION = 1;
const MIN_PASSWORD_LENGTH = 12;

// =============================================================================
// ENCRYPTION
// =============================================================================

/**
 * Encrypt private key for storage
 */
export async function encryptPrivateKey(
  privateKeyHex: string,
  password: string
): Promise<string> {
  // Validate password
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }

  const salt = randomBytes(32);
  const key = pbkdf2Sync(password, salt, KDF_ITERATIONS, 32, 'sha256');
  const iv = randomBytes(16);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(privateKeyHex, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  const file: EncryptedKeyFile = {
    version: SUPPORTED_VERSION,
    algorithm: ALGORITHM,
    kdf: 'pbkdf2',
    kdfParams: {
      iterations: KDF_ITERATIONS,
      salt: salt.toString('hex'),
    },
    cipher: {
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      ciphertext: encrypted.toString('hex'),
    },
  };

  logger.info('Private key encrypted successfully');
  return JSON.stringify(file, null, 2);
}

/**
 * Decrypt private key from file
 */
export async function decryptPrivateKey(
  filePath: string,
  password: string
): Promise<string> {
  // Read file
  const content = await fs.readFile(filePath, 'utf8');

  let file: EncryptedKeyFile;
  try {
    file = JSON.parse(content) as EncryptedKeyFile;
  } catch {
    throw new Error('Invalid key file format: not valid JSON');
  }

  // Version check
  if (file.version !== SUPPORTED_VERSION) {
    throw new Error(`Unsupported key file version: ${String(file.version)}, expected: ${SUPPORTED_VERSION}`);
  }

  // Validate structure
  if (!file.kdfParams?.salt || !file.cipher?.iv || !file.cipher?.tag || !file.cipher?.ciphertext) {
    throw new Error('Invalid key file structure: missing required fields');
  }

  // Derive key
  const salt = Buffer.from(file.kdfParams.salt, 'hex');
  const key = pbkdf2Sync(password, salt, file.kdfParams.iterations, 32, 'sha256');

  // Decrypt
  const iv = Buffer.from(file.cipher.iv, 'hex');
  const tag = Buffer.from(file.cipher.tag, 'hex');
  const ciphertext = Buffer.from(file.cipher.ciphertext, 'hex');

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  try {
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);

    logger.info('Private key decrypted successfully');
    return decrypted.toString('utf8');
  } catch {
    throw new Error('Failed to decrypt: invalid password or corrupted file');
  }
}
```

**Изменения в kaspa-wallet.adapter.ts:464-468:**
```typescript
import { decryptPrivateKey } from './key-encryption';

// В createWalletAdapter():
} else if (config.privateKeyFile) {
  if (!config.keyPassword) {
    throw new Error('Key password required for encrypted key file (set WALLET_KEY_PASSWORD)');
  }
  privateKeyHex = await decryptPrivateKey(config.privateKeyFile, config.keyPassword);
  logger.info('Loaded encrypted private key from file');
}
```

---

### 2.2 Double Payout Prevention (~3h) - ИСПРАВЛЕННЫЙ ПОДХОД

**Проблема:** При crash между созданием payout и broadcast возможны двойные выплаты.

**ВАЖНО:** Решение должно соответствовать DDD архитектуре проекта!

#### Шаг 1: Prisma Migration

Создать migration:
```bash
npx prisma migrate dev --name add_payout_lock
```

**Добавить в `prisma/schema.prisma` (модель Miner):**
```prisma
model Miner {
  // ... existing fields ...
  payoutLocked    Boolean   @default(false) @map("payout_locked")
  payoutLockedAt  DateTime? @map("payout_locked_at") @db.Timestamptz(6)
}
```

#### Шаг 2: Расширить MinerRepository (DDD-правильно!)

**Файл:** `src/stealth/repository.ts` - добавить функции блокировки:

```typescript
/**
 * Lock miners for payout (prevents double payouts)
 * Returns list of successfully locked miner IDs
 */
export async function lockMinersForPayout(
  minerIds: string[]
): Promise<string[]> {
  if (minerIds.length === 0) return [];

  // Use SKIP LOCKED to avoid blocking
  const result = await prisma.$executeRaw`
    UPDATE miners_balance
    SET payout_locked = true, payout_locked_at = NOW()
    WHERE miner_id = ANY(${minerIds}::text[])
      AND payout_locked = false
  `;

  // Return IDs of locked miners
  const locked = await prisma.miner.findMany({
    where: {
      minerId: { in: minerIds },
      payoutLocked: true,
    },
    select: { minerId: true },
  });

  return locked.map(m => m.minerId);
}

/**
 * Unlock miners after payout completion
 */
export async function unlockMiners(minerIds: string[]): Promise<void> {
  if (minerIds.length === 0) return;

  await prisma.miner.updateMany({
    where: { minerId: { in: minerIds } },
    data: { payoutLocked: false, payoutLockedAt: null },
  });
}

/**
 * Cleanup stale locks (for crash recovery)
 * Unlocks miners locked more than 10 minutes ago
 */
export async function cleanupStaleLocks(maxAgeMinutes = 10): Promise<number> {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);

  const result = await prisma.miner.updateMany({
    where: {
      payoutLocked: true,
      payoutLockedAt: { lt: cutoff },
    },
    data: { payoutLocked: false, payoutLockedAt: null },
  });

  if (result.count > 0) {
    logger.warn(`Cleaned up ${result.count} stale payout locks`);
  }

  return result.count;
}
```

#### Шаг 3: Использовать withTransaction в payout.ts

**Файл:** `src/treasury/payout.ts` - изменить processPayouts():

```typescript
import { withTransaction } from '../core/infrastructure/prisma/transaction';
import { lockMinersForPayout, unlockMiners, cleanupStaleLocks } from '../stealth/repository';

async processPayouts(): Promise<void> {
  if (this.payoutMutex.isLocked()) {
    logger.debug('Payout processing already in progress, skipping');
    return;
  }

  await this.payoutMutex.runExclusive(async () => {
    try {
      // Cleanup stale locks from previous crashes
      await cleanupStaleLocks();

      // Get miners with sufficient balance
      const miners = await getStealthMinersWithBalance(this.payoutConfig.minPayoutAmount);
      if (miners.length === 0) return;

      const minerIds = miners.map(m => m.minerId);

      // Lock miners atomically
      const lockedIds = await lockMinersForPayout(minerIds);
      if (lockedIds.length === 0) {
        logger.warn('No miners could be locked, skipping payout');
        return;
      }

      // Filter to only locked miners
      const lockedMiners = miners.filter(m => lockedIds.includes(m.minerId));

      logger.info(`Processing payouts for ${lockedMiners.length} locked miners`);

      try {
        // Process batches
        const batches = groupPayouts(
          lockedMiners.map(m => ({ minerId: m.minerId, amount: m.balance })),
          { /* batch config */ }
        );

        for (const batch of batches) {
          await this.processBatch(batch, lockedMiners);
        }
      } finally {
        // Always unlock miners (even on error)
        await unlockMiners(lockedIds);
      }
    } catch (error) {
      const errorMsg = getErrorMessage(error);
      logger.error(`Payout processing failed: ${errorMsg}`);
    }
  });
}
```

---

### 2.3 Prisma Migrations in Docker (~1h)

**Файл:** `docker/entrypoint.sh` (создать новый):

```bash
#!/bin/sh
set -e

echo "Running database migrations..."
npx prisma migrate deploy

echo "Starting pool..."
exec node dist/index.js
```

**Изменения в Dockerfile:**

```dockerfile
# Build stage - добавить prisma
COPY prisma/ ./prisma/
RUN npx prisma generate

# Runtime stage - скопировать prisma
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
```

---

## Checklist

- [x] key-encryption.ts создан с валидацией
- [x] decryptPrivateKey интегрирован в adapter
- [ ] Unit tests для encryption/decryption (опционально)
- [x] payout_locked поля добавлены в Prisma schema
- [x] Migration создана: `sql/migrations/005_payout_lock.sql`
- [x] lockMinersForPayout/unlockMiners добавлены в repository
- [x] cleanupStaleLocks для crash recovery
- [x] processPayouts использует locking
- [x] entrypoint.sh создан
- [x] Dockerfile обновлён
- [x] TypeScript check проходит

---

## Критические файлы

- `src/wallet/infrastructure/key-encryption.ts` (new)
- `src/wallet/infrastructure/kaspa-wallet.adapter.ts`
- `src/stealth/repository.ts`
- `src/treasury/payout.ts`
- `prisma/schema.prisma`
- `docker/Dockerfile`
- `docker/entrypoint.sh` (new)

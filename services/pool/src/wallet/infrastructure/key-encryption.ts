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

interface EncryptedKeyFileKdfParams {
  iterations: number;
  salt: string; // hex
}

interface EncryptedKeyFileCipher {
  iv: string; // hex
  tag: string; // hex
  ciphertext: string; // hex
}

interface EncryptedKeyFile {
  version: number;
  algorithm: string;
  kdf: string;
  kdfParams?: EncryptedKeyFileKdfParams;
  cipher?: EncryptedKeyFileCipher;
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
export function encryptPrivateKey(
  privateKeyHex: string,
  password: string
): string {
  // Validate password
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${String(MIN_PASSWORD_LENGTH)} characters`);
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
    throw new Error(`Unsupported key file version: ${String(file.version)}, expected: ${String(SUPPORTED_VERSION)}`);
  }

  // Validate structure
  if (
    !file.kdfParams ||
    !file.cipher ||
    typeof file.kdfParams.salt !== 'string' ||
    typeof file.cipher.iv !== 'string' ||
    typeof file.cipher.tag !== 'string' ||
    typeof file.cipher.ciphertext !== 'string'
  ) {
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

/**
 * Save encrypted private key to file
 */
export async function saveEncryptedKey(
  privateKeyHex: string,
  password: string,
  filePath: string
): Promise<void> {
  const encrypted = encryptPrivateKey(privateKeyHex, password);
  await fs.writeFile(filePath, encrypted, { mode: 0o600 });
  logger.info(`Encrypted key saved to ${filePath}`);
}

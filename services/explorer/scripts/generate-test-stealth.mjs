/**
 * Generate test stealth output with known keys for testing the scanner
 */

import { secp256k1 } from "@noble/curves/secp256k1.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";

const VIEW_TAG_DOMAIN = new TextEncoder().encode("StealthViewTag");
const BLINDING_FACTOR_DOMAIN = new TextEncoder().encode("StealthBlindingFactor");

// Generate random 32-byte secret
function generateSecret() {
  return randomBytes(32);
}

// Get public key from secret (compressed, 33 bytes)
function getPublicKey(secret) {
  return secp256k1.getPublicKey(secret, true);
}

// Get x-only pubkey (32 bytes) from compressed pubkey
function toXOnly(compressedPubkey) {
  return compressedPubkey.slice(1, 33);
}

function bytesToBigInt(bytes) {
  return BigInt("0x" + bytesToHex(bytes));
}

// Main generation
console.log("=== Generating Test Stealth Keys ===\n");

// 1. Generate recipient keys (scan_secret, spend_secret)
const scanSecret = generateSecret();
const spendSecret = generateSecret();
const scanPubkey = getPublicKey(scanSecret);
const spendPubkey = getPublicKey(spendSecret);

console.log("RECIPIENT KEYS (save these for scanner):");
console.log("----------------------------------------");
console.log("scan_secret:  ", bytesToHex(scanSecret));
console.log("spend_pubkey: ", bytesToHex(toXOnly(spendPubkey)));
console.log("");

// 2. Generate ephemeral keypair (sender generates this)
const ephemeralSecret = generateSecret();
const ephemeralPubkey = getPublicKey(ephemeralSecret); // R = r * G

// 3. Compute shared secret: S = r * scan_pubkey (sender computes)
// Which equals: S = scan_secret * R (recipient computes)
const sharedSecret = secp256k1.getSharedSecret(ephemeralSecret, scanPubkey);
const sharedX = sharedSecret.slice(1, 33);

// 4. Compute view_tag
const viewTagHash = blake2b(sharedX, { key: VIEW_TAG_DOMAIN, dkLen: 32 });
const viewTag = viewTagHash[0];

// 5. Compute blinding factor
const blindingFactor = blake2b(sharedX, { key: BLINDING_FACTOR_DOMAIN, dkLen: 32 });

// 6. Compute destination pubkey: P = spend_pubkey + blinding_factor * G
const tweakPoint = secp256k1.Point.BASE.multiply(bytesToBigInt(blindingFactor));
const spendPoint = secp256k1.Point.fromHex(bytesToHex(spendPubkey));
const destinationPoint = spendPoint.add(tweakPoint);
const destinationPubkey = toXOnly(destinationPoint.toBytes(true));

console.log("STEALTH OUTPUT DATA (for database):");
console.log("------------------------------------");
console.log("ephemeral_pubkey:   ", bytesToHex(ephemeralPubkey));
console.log("view_tag:           ", viewTag);
console.log("destination_pubkey: ", bytesToHex(destinationPubkey));
console.log("");

// SQL to update existing record or insert
console.log("SQL TO UPDATE EXISTING STEALTH OUTPUT:");
console.log("--------------------------------------");
console.log(`
UPDATE stealth_outputs
SET
  ephemeral_pubkey = '${bytesToHex(ephemeralPubkey)}',
  view_tag = ${viewTag},
  destination_pubkey = '${bytesToHex(destinationPubkey)}',
  amount = 100000000,
  is_spent = false
WHERE id = (SELECT id FROM stealth_outputs ORDER BY id LIMIT 1);
`);

// Verification
console.log("\n=== Verification ===");
console.log("Verifying scan_secret can find this output...");

// Recipient side: compute shared secret using scan_secret and ephemeral_pubkey
const recipientShared = secp256k1.getSharedSecret(scanSecret, ephemeralPubkey);
const recipientSharedX = recipientShared.slice(1, 33);

// Verify view tag
const recipientViewTagHash = blake2b(recipientSharedX, { key: VIEW_TAG_DOMAIN, dkLen: 32 });
const recipientViewTag = recipientViewTagHash[0];
console.log("View tag matches:", recipientViewTag === viewTag, `(${recipientViewTag} === ${viewTag})`);

// Verify destination
const recipientBlinding = blake2b(recipientSharedX, { key: BLINDING_FACTOR_DOMAIN, dkLen: 32 });
const recipientTweak = secp256k1.Point.BASE.multiply(bytesToBigInt(recipientBlinding));
const recipientSpendPoint = secp256k1.Point.fromHex(bytesToHex(spendPubkey));
const recipientDestPoint = recipientSpendPoint.add(recipientTweak);
const recipientDestPubkey = toXOnly(recipientDestPoint.toBytes(true));
console.log("Destination matches:", bytesToHex(recipientDestPubkey) === bytesToHex(destinationPubkey));

console.log("\n=== Done ===");

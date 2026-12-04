import { config } from "../config";

export type AddressType =
  | "pubkey"
  | "pubkey_ecdsa"
  | "pubkey_mldsa"
  | "script_hash"
  | "stealth"
  | "unknown";

export function getAddressType(address: string): AddressType {
  if (!address) return "unknown";

  // Stealth addresses
  if (address.startsWith("qs:") || address.startsWith("qstest:")) {
    return "stealth";
  }

  // Regular addresses - determine by prefix
  // Accept both family prefixes: kaspa* and qaspa* (alias)
  const regularPrefixes = [
    "kaspa:",
    "kaspatest:",
    "kaspasim:",
    "kaspadev:",
    "qaspa:",
    "qaspatest:",
    "qaspasim:",
    "qaspadev:",
  ];

  for (const prefix of regularPrefixes) {
    if (address.startsWith(prefix)) {
      return "pubkey";
    }
  }

  return "unknown";
}

export function isStealthAddress(address: string): boolean {
  return getAddressType(address) === "stealth";
}

export function canQueryBalance(address: string): boolean {
  const type = getAddressType(address);
  return type !== "stealth" && type !== "unknown";
}

export function formatAddress(address: string, short = false): string {
  if (!address) return "";
  if (!short) return address;

  // qaspa:qz1234...5678
  const parts = address.split(":");
  if (parts.length !== 2) return address;

  const [prefix, payload] = parts;
  if (payload.length <= 16) return address;

  return `${prefix}:${payload.slice(0, 8)}...${payload.slice(-8)}`;
}

// Display policy: show regular addresses as qaspa* in UI, but accept kaspa* as alias
export function toDisplayAddress(address: string): string {
  if (!address) return "";

  // Stealth prefixes remain canonical (qs/qstest)
  if (address.startsWith("qs:") || address.startsWith("qstest:")) return address;

  // Regular aliases: show qaspa* in UI
  if (address.startsWith("kaspa:")) return "qaspa:" + address.slice("kaspa:".length);
  if (address.startsWith("kaspatest:"))
    return "qaspatest:" + address.slice("kaspatest:".length);
  if (address.startsWith("kaspasim:"))
    return "qaspasim:" + address.slice("kaspasim:".length);
  if (address.startsWith("kaspadev:"))
    return "qaspadev:" + address.slice("kaspadev:".length);

  return address;
}

export function toCopyAddress(address: string): string {
  // Copy exactly what we show in the UI
  return toDisplayAddress(address);
}

export function getAddressExplorerUrl(address: string): string {
  return `/addresses/${address}`;
}

// Validate address syntax (quick regex check, not full bech32 decode)
export const isValidQaspaAddressSyntax = (address: string): boolean =>
  /^(kaspa|kaspatest|kaspasim|kaspadev|qaspa|qaspatest|qaspasim|qaspadev|qs|qstest):[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{20,200}$/.test(
    address
  );

// Check if address matches current network prefix
export function isCurrentNetworkAddress(address: string): boolean {
  const prefix = config.network.addressPrefix;
  const stealthPrefix = config.network.stealthPrefix;

  // Accept both kaspa* and qaspa* for regular addresses
  if (prefix === "qaspa" || prefix === "kaspa") {
    return (
      address.startsWith("kaspa:") ||
      address.startsWith("qaspa:") ||
      address.startsWith(`${stealthPrefix}:`)
    );
  }

  // Testnet
  if (prefix === "qaspatest" || prefix === "kaspatest") {
    return (
      address.startsWith("kaspatest:") ||
      address.startsWith("qaspatest:") ||
      address.startsWith(`${stealthPrefix}:`)
    );
  }

  return address.startsWith(`${prefix}:`) || address.startsWith(`${stealthPrefix}:`);
}

/**
 * WASM Initialization for Network Layer
 *
 * Initializes kaspa-wasm SDK with proper WebSocket shim for Node.js.
 * RpcClient requires W3C WebSocket API which is not available in Node.js.
 * Uses ws package which provides browser-compatible WebSocket API.
 */

import { initConsolePanicHook } from 'kaspa-wasm';
import { getErrorMessage } from '../utils/errors';
import logger from '../utils/logger';

let wasmInitialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Initialize WASM SDK for RPC client usage.
 *
 * This function:
 * 1. Installs W3C WebSocket shim for Node.js (RpcClient requirement)
 * 2. Enables console panic hook for better WASM error messages
 *
 * Safe to call multiple times - will only initialize once.
 */
export async function initWasm(): Promise<void> {
  if (wasmInitialized) {
    return;
  }

  // Prevent concurrent initialization
  if (initPromise) {
    return initPromise;
  }

  initPromise = doInit();
  await initPromise;
}

function doInit(): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      // websocket-polyfill is imported at top level and installs global WebSocket shim
      logger.debug('Using websocket-polyfill for Node.js WebSocket compatibility');

      // Enable panic hook for better WASM error messages
      initConsolePanicHook();

      wasmInitialized = true;
      logger.info('WASM SDK initialized successfully');
      resolve();
    } catch (error) {
      initPromise = null;
      const message = getErrorMessage(error);
      logger.error(`Failed to initialize WASM SDK: ${message}`);
      reject(error instanceof Error ? error : new Error(message));
    }
  });
}

/**
 * Check if WASM SDK is initialized.
 */
export function isWasmInitialized(): boolean {
  return wasmInitialized;
}

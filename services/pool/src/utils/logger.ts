import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { AsyncLocalStorage } from 'async_hooks';
import { randomBytes } from 'crypto';

// =============================================================================
// REQUEST CONTEXT (Trace ID support)
// =============================================================================

interface RequestContext {
  traceId: string;
  spanId?: string;
  minerId?: string;
  connectionId?: string;
}

/**
 * AsyncLocalStorage for request context propagation
 * Allows trace ID to flow through async call chains
 */
export const requestContext = new AsyncLocalStorage<RequestContext>();

/**
 * Generate a new trace ID (16 hex chars)
 */
export function generateTraceId(): string {
  return randomBytes(8).toString('hex');
}

/**
 * Get current trace ID from context, or generate new one
 */
export function getTraceId(): string {
  return requestContext.getStore()?.traceId ?? generateTraceId();
}

/**
 * Get current request context
 */
export function getRequestContext(): RequestContext | undefined {
  return requestContext.getStore();
}

/**
 * Run function with trace context
 */
export function withTraceContext<T>(
  context: Partial<RequestContext>,
  fn: () => T
): T {
  const ctx: RequestContext = {
    traceId: context.traceId ?? generateTraceId(),
    ...context,
  };
  return requestContext.run(ctx, fn);
}

// =============================================================================
// LOGGER SETUP
// =============================================================================

const fileTransport = new DailyRotateFile({
  filename: 'logs/qaspa-pool-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxFiles: '14d',
  maxSize: '20m',
});

/**
 * Custom format that includes trace ID from context
 */
const traceIdFormat = winston.format((info) => {
  const ctx = requestContext.getStore();
  if (ctx?.traceId) {
    info.traceId = ctx.traceId;
  }
  if (ctx?.minerId) {
    info.minerId = ctx.minerId;
  }
  if (ctx?.connectionId) {
    info.connectionId = ctx.connectionId;
  }
  return info;
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL ?? 'info',
  format: winston.format.combine(
    traceIdFormat(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'qaspa-pool' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, traceId, ...meta }) => {
          const traceStr = traceId ? `[${String(traceId).slice(0, 8)}] ` : '';
          const metaStr = Object.keys(meta).length > 1 ? JSON.stringify(meta) : '';
          return `${String(timestamp)} ${traceStr}[${level}]: ${String(message)} ${metaStr}`;
        })
      ),
    }),
    fileTransport,
  ],
});

// Handle uncaught exceptions
logger.exceptions.handle(new winston.transports.File({ filename: 'logs/exceptions.log' }));

export default logger;

/**
 * Health Check Module
 *
 * Provides health check endpoints for Kubernetes probes and monitoring.
 */

import { Router, type Request, type Response } from 'express';
import type { NetworkAdapter } from '../network/types';
import type { TemplateManager } from '../pool/templates';
import { getErrorMessage } from '../utils/errors';
import logger from '../utils/logger';

interface HealthCheck {
  status: 'ok' | 'warning' | 'error';
  message?: string;
  latencyMs?: number;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: {
    node: HealthCheck;
    database: HealthCheck;
    redis: HealthCheck;
    templates: HealthCheck;
  };
  uptime: number;
  version: string;
}

/**
 * Health check timeout in milliseconds
 */
const HEALTH_CHECK_TIMEOUT_MS = 5000;

/**
 * Wrap a health check promise with timeout, returning error result on timeout
 */
async function withHealthTimeout(
  promise: Promise<HealthCheck>,
  name: string
): Promise<HealthCheck> {
  const start = Date.now();
  try {
    return await Promise.race([
      promise,
      new Promise<HealthCheck>((_, reject) => {
        setTimeout(() => {
          reject(new Error('timeout'));
        }, HEALTH_CHECK_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return {
      status: 'error',
      message: `${name} health check timed out after ${String(HEALTH_CHECK_TIMEOUT_MS)}ms`,
      latencyMs: Date.now() - start,
    };
  }
}

export class HealthMonitor {
  private readonly startTime = Date.now();

  constructor(
    private readonly network: NetworkAdapter,
    private readonly templateManager: TemplateManager,
    private readonly version: string = '0.1.0'
  ) {}

  async getHealth(): Promise<HealthStatus> {
    const [nodeCheck, databaseCheck, redisCheck] = await Promise.all([
      withHealthTimeout(this.checkNode(), 'Node'),
      withHealthTimeout(this.checkDatabase(), 'Database'),
      withHealthTimeout(this.checkRedis(), 'Redis'),
    ]);

    const templateCheck = this.checkTemplates();

    const checks = {
      node: nodeCheck,
      database: databaseCheck,
      redis: redisCheck,
      templates: templateCheck,
    };

    const hasError = Object.values(checks).some((c) => c.status === 'error');
    const hasWarning = Object.values(checks).some((c) => c.status === 'warning');

    return {
      status: hasError ? 'unhealthy' : hasWarning ? 'degraded' : 'healthy',
      checks,
      uptime: Date.now() - this.startTime,
      version: this.version,
    };
  }

  private async checkNode(): Promise<HealthCheck> {
    const start = Date.now();
    try {
      const isReady = await this.network.isReady();
      return {
        status: isReady ? 'ok' : 'warning',
        message: isReady ? 'Node is synced' : 'Node is not synced',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      const message = getErrorMessage(error);
      return {
        status: 'error',
        message: `Node unreachable: ${message}`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private async checkDatabase(): Promise<HealthCheck> {
    const start = Date.now();
    try {
      const { checkDatabaseConnection } = await import('../core/infrastructure');
      const isConnected = await checkDatabaseConnection();
      if (!isConnected) {
        return {
          status: 'error',
          message: 'Database not connected',
          latencyMs: Date.now() - start,
        };
      }
      return {
        status: 'ok',
        message: 'Database connected (Prisma)',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      const message = getErrorMessage(error);
      return {
        status: 'error',
        message: `Database error: ${message}`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private async checkRedis(): Promise<HealthCheck> {
    const start = Date.now();
    try {
      const { getRedis, isRedisInitialized } = await import('../redis');
      if (!isRedisInitialized()) {
        return {
          status: 'error',
          message: 'Redis not initialized',
          latencyMs: Date.now() - start,
        };
      }
      await getRedis().ping();
      return {
        status: 'ok',
        message: 'Redis connected',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      const message = getErrorMessage(error);
      return {
        status: 'error',
        message: `Redis error: ${message}`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private checkTemplates(): HealthCheck {
    const template = this.templateManager.getCurrentTemplate();
    if (!template) {
      return {
        status: 'warning',
        message: 'No block template available',
      };
    }

    const ageMs = Date.now() - template.timestamp;
    if (ageMs > 60000) {
      return {
        status: 'warning',
        message: `Template is stale (${String(Math.round(ageMs / 1000))}s old)`,
      };
    }

    return {
      status: 'ok',
      message: `Template daaScore: ${template.block.header.daaScore.toString()}`,
    };
  }

  createRouter(): Router {
    const router = Router();

    router.get('/health', (req: Request, res: Response) => {
      void (async (): Promise<void> => {
        try {
          const health = await this.getHealth();
          const statusCode = health.status === 'unhealthy' ? 503 : 200;
          res.status(statusCode).json(health);
        } catch (error) {
          const message = getErrorMessage(error);
          logger.error(`Health check error: ${message}`);
          res.status(500).json({ status: 'error', message });
        }
      })();
    });

    router.get('/ready', (req: Request, res: Response) => {
      void (async (): Promise<void> => {
        try {
          const health = await this.getHealth();
          if (health.status === 'unhealthy') {
            res.status(503).json({ ready: false });
          } else {
            res.status(200).json({ ready: true });
          }
        } catch {
          res.status(503).json({ ready: false });
        }
      })();
    });

    router.get('/live', (_req: Request, res: Response) => {
      res.status(200).json({ alive: true });
    });

    return router;
  }
}

/**
 * REST API Module
 *
 * Provides REST API endpoints for pool dashboard.
 * Uses Prisma-based services for data access.
 */

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { TemplateManager } from '../pool/templates';
import { prisma } from '../core/infrastructure';

// V2 Routes (Prisma-based)
import {
  createBlocksRouteV2,
  createMinersRouteV2,
  createStatsRouteV2,
  createPayoutsRouteV2,
} from './routes/v2';

// API Services
import {
  StatsApiService,
  BlocksApiService,
  MinersApiService,
  PayoutsApiService,
} from './services';

// Stats repository for StatsApiService
import { PrismaStatsRepository } from '../features/stats';

export interface ApiConfig {
  templateManager: TemplateManager;
  startTime: number;
  getConnectedAddresses?: () => Set<string>;
}

// =============================================================================
// RATE LIMITERS
// =============================================================================

/**
 * General API rate limiter - 100 requests per minute per IP
 */
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

/**
 * Strict rate limiter for sensitive endpoints - 10 requests per minute per IP
 */
const strictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests to sensitive endpoint, please try again later' },
});

// =============================================================================
// ROUTER FACTORY
// =============================================================================

/**
 * Create API router with all endpoints
 */
export function createApiRouter(config: ApiConfig): Router {
  const router = Router();

  // Apply general rate limiting to all API routes
  router.use('/api/', apiLimiter);

  // Apply strict rate limiting to sensitive endpoints
  router.use('/api/v1/miners/:minerId/payouts', strictLimiter);

  // Create services with Prisma client
  const statsRepository = new PrismaStatsRepository(prisma);
  const statsService = new StatsApiService(statsRepository);
  const blocksService = new BlocksApiService(prisma);
  const minersService = new MinersApiService(prisma, config.getConnectedAddresses);
  const payoutsService = new PayoutsApiService(prisma);

  // Mount all route handlers under /api/v1
  router.use('/api/v1', createStatsRouteV2(statsService, config.templateManager, config.startTime));
  router.use('/api/v1', createBlocksRouteV2(blocksService));
  router.use('/api/v1', createMinersRouteV2(minersService));
  router.use('/api/v1', createPayoutsRouteV2(payoutsService));

  return router;
}

// Re-export services for external use
export {
  StatsApiService,
  BlocksApiService,
  MinersApiService,
  PayoutsApiService,
} from './services';

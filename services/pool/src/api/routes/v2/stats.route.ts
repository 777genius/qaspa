/**
 * Stats API Route (v2)
 *
 * Thin controller using StatsApiService.
 */

import { Router, type Request, type Response } from 'express';
import type { StatsApiService } from '../../services';
import type { TemplateManager } from '../../../pool/templates';
import { poolMetrics } from '../../../monitoring/metrics';
import { getErrorMessage } from '../../../utils/errors';
import logger from '../../../utils/logger';

interface ExtendedStatsResponse {
  hashrate: number;
  networkHashrate: number | null;
  networkDifficulty: number | null;
  connectedMiners: number;
  activeWorkers: number;
  blocksFound: number;
  blocksConfirmed: number;
  totalPaid: string;
  currentDaaScore: string | null;
  nodeConnected: boolean;
  nodeSynced: boolean;
  uptime: number;
  updatedAt: string;
}

export function createStatsRouteV2(
  statsService: StatsApiService,
  templateManager: TemplateManager,
  startTime: number
): Router {
  const router = Router();

  // Get pool stats
  router.get('/stats', (_req: Request, res: Response) => {
    void (async (): Promise<void> => {
      try {
        const dbStats = await statsService.getPoolStats();

        // Get current template info
        const template = templateManager.getCurrentTemplate();

        // Get node status from metrics
        const nodeConnected = await getGaugeValue(poolMetrics.nodeConnected);
        const nodeSynced = await getGaugeValue(poolMetrics.nodeSynced);

        const stats: ExtendedStatsResponse = {
          hashrate: dbStats?.hashrate ?? 0,
          networkHashrate: dbStats?.networkHashrate ?? null,
          networkDifficulty: dbStats?.networkDifficulty ?? null,
          connectedMiners: dbStats?.connectedMiners ?? 0,
          activeWorkers: dbStats?.activeWorkers ?? 0,
          blocksFound: dbStats?.blocksFound ?? 0,
          blocksConfirmed: dbStats?.blocksConfirmed ?? 0,
          totalPaid: dbStats?.totalPaid ?? '0',
          currentDaaScore: template?.block.header.daaScore.toString() ?? null,
          nodeConnected: nodeConnected === 1,
          nodeSynced: nodeSynced === 1,
          uptime: Date.now() - startTime,
          updatedAt: dbStats?.updatedAt ?? new Date().toISOString(),
        };

        res.json(stats);
      } catch (error) {
        const message = getErrorMessage(error);
        logger.error(`Stats API error: ${message}`);
        res.status(500).json({ error: 'Internal server error' });
      }
    })();
  });

  // Get top miners
  router.get('/stats/top-miners', (req: Request, res: Response) => {
    void (async (): Promise<void> => {
      try {
        const limit = Math.min(
          100,
          Math.max(1, parseInt(req.query.limit as string, 10) || 10)
        );

        const topMiners = await statsService.getTopMiners(limit);
        res.json({ miners: topMiners });
      } catch (error) {
        const message = getErrorMessage(error);
        logger.error(`Top miners API error: ${message}`);
        res.status(500).json({ error: 'Internal server error' });
      }
    })();
  });

  return router;
}

/**
 * Get gauge value from Prometheus metric
 */
async function getGaugeValue(
  gauge: { get: () => Promise<{ values: { value: number }[] }> }
): Promise<number> {
  try {
    const metric = await gauge.get();
    return metric.values[0]?.value ?? 0;
  } catch {
    return 0;
  }
}

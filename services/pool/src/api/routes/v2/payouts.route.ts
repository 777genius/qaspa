/**
 * Payouts API Route (v2)
 *
 * Thin controller using PayoutsApiService.
 */

import { Router, type Request, type Response } from 'express';
import type { PayoutsApiService, PayoutStatus, PayoutType } from '../../services';
import { getErrorMessage } from '../../../utils/errors';
import logger from '../../../utils/logger';

export function createPayoutsRouteV2(
  payoutsService: PayoutsApiService
): Router {
  const router = Router();

  // List payouts
  router.get('/payouts', (req: Request, res: Response) => {
    void (async (): Promise<void> => {
      try {
        const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
        const limit = Math.min(
          100,
          Math.max(1, parseInt(req.query.limit as string, 10) || 50)
        );
        const status = req.query.status as PayoutStatus | undefined;
        const minerId = req.query.minerId as string | undefined;
        const type = req.query.type as PayoutType | undefined;

        // Validate status
        const validStatuses: PayoutStatus[] = [
          'PENDING',
          'BROADCASTING',
          'CONFIRMED',
          'FAILED',
        ];
        const validStatus =
          status && validStatuses.includes(status) ? status : undefined;

        // Validate type
        const validTypes: PayoutType[] = ['stealth', 'regular'];
        const validType =
          type && validTypes.includes(type) ? type : undefined;

        const result = await payoutsService.listPayouts({
          page,
          limit,
          status: validStatus,
          minerId,
          type: validType,
        });

        res.json(result);
      } catch (error) {
        const message = getErrorMessage(error);
        logger.error(`Payouts API error: ${message}`);
        res.status(500).json({ error: 'Internal server error' });
      }
    })();
  });

  // Get payout stats
  router.get('/payouts/stats', (_req: Request, res: Response) => {
    void (async (): Promise<void> => {
      try {
        const stats = await payoutsService.getStats();
        res.json(stats);
      } catch (error) {
        const message = getErrorMessage(error);
        logger.error(`Payout stats API error: ${message}`);
        res.status(500).json({ error: 'Internal server error' });
      }
    })();
  });

  return router;
}

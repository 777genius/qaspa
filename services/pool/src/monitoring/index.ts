/**
 * Monitoring module
 *
 * Provides health checks and Prometheus metrics.
 */

export { HealthMonitor, type HealthStatus } from './health';
export {
  poolMetrics,
  getMetricsHandler,
  startMetricsUpdater,
  recordRpcLatency,
  getRegistry,
} from './metrics';

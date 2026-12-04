import logger from './logger';

type CleanupFn = () => Promise<void>;

class ShutdownManager {
  private cleanupFns: CleanupFn[] = [];
  private isShuttingDown = false;

  register(fn: CleanupFn): void {
    this.cleanupFns.push(fn);
  }

  async shutdown(signal: string): Promise<void> {
    if (this.isShuttingDown) {
      logger.warn('Shutdown already in progress');
      return;
    }

    this.isShuttingDown = true;
    logger.info(`Graceful shutdown initiated (signal: ${signal})`);

    const timeout = setTimeout(() => {
      logger.error('Shutdown timeout, forcing exit');
      process.exit(1);
    }, 30000);

    for (const fn of this.cleanupFns.reverse()) {
      try {
        await fn();
      } catch (error) {
        logger.error(`Cleanup function failed: ${String(error)}`);
      }
    }

    clearTimeout(timeout);
    logger.info('Graceful shutdown completed');
    process.exit(0);
  }
}

export const shutdownManager = new ShutdownManager();

// Register signal handlers
const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT', 'SIGHUP'];
for (const signal of signals) {
  process.on(signal, () => {
    void shutdownManager.shutdown(signal);
  });
}

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error(`Uncaught exception: ${error.message}`);
  logger.error(`Stack trace: ${error.stack ?? 'no stack'}`);
  void shutdownManager.shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${String(reason)}`);
  void shutdownManager.shutdown('unhandledRejection');
});

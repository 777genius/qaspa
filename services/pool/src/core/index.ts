/**
 * Core Module
 *
 * Shared infrastructure and DDD building blocks.
 */

// Domain
export {
  AggregateRoot,
  BaseDomainEvent,
  type DomainEvent,
  type IRepository,
} from './domain';

// Events
export {
  DomainEventEmitter,
  type IEventEmitter,
  type IEventHandler,
} from './events';

// Scheduling
export { ScheduledJob, type ILogger } from './scheduling';

// Infrastructure (Prisma)
export * from './infrastructure';

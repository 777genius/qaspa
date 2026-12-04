/**
 * Core Domain Module
 *
 * Exports base classes and interfaces for DDD building blocks.
 */

export { AggregateRoot } from './aggregate-root';
export { BaseDomainEvent, type DomainEvent } from './domain-event';
export type { IRepository } from './repository.interface';

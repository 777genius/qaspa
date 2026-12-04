/**
 * Aggregate Root Base
 *
 * Base class for DDD aggregates. Provides domain event management.
 * Aggregates encapsulate business logic and maintain consistency.
 */

import type { DomainEvent } from './domain-event';

export abstract class AggregateRoot<TId> {
  protected readonly _id: TId;
  private _domainEvents: DomainEvent[] = [];

  constructor(id: TId) {
    this._id = id;
  }

  get id(): TId {
    return this._id;
  }

  /**
   * Add a domain event to be dispatched after persistence
   */
  protected addDomainEvent(event: DomainEvent): void {
    this._domainEvents.push(event);
  }

  /**
   * Pull all domain events and clear the list
   * Called by infrastructure after persistence
   */
  pullDomainEvents(): DomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents = [];
    return events;
  }

  /**
   * Check if there are pending domain events
   */
  hasDomainEvents(): boolean {
    return this._domainEvents.length > 0;
  }
}

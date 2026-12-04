/**
 * Domain Event Base
 *
 * Base interface for all domain events in the system.
 * Events are immutable and carry information about something that happened.
 */

export interface DomainEvent {
  readonly occurredOn: Date;
  readonly eventName: string;
}

/**
 * Domain Event Base Class
 */
export abstract class BaseDomainEvent implements DomainEvent {
  readonly occurredOn: Date;

  constructor() {
    this.occurredOn = new Date();
  }

  abstract get eventName(): string;
}

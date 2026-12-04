/**
 * Mock Event Collector for E2E Tests
 *
 * Collects all domain events emitted during test execution
 * for verification in assertions.
 */

import type { DomainEvent } from '../../src/core/domain/domain-event';
import type { IEventHandler } from '../../src/core/events/event-emitter';

export class MockEventCollector {
  private _events: DomainEvent[] = [];

  /**
   * Get all collected events
   */
  get events(): readonly DomainEvent[] {
    return this._events;
  }

  /**
   * Create an event handler that collects events.
   * Use this to register with eventEmitter.on()
   */
  createHandler<T extends DomainEvent>(): IEventHandler<T> {
    const self = this;
    return {
      async handle(event: T): Promise<void> {
        self._events.push(event);
      },
    };
  }

  /**
   * Get events filtered by event name
   */
  getEventsOfType<T extends DomainEvent>(eventName: string): T[] {
    return this._events.filter((e) => e.eventName === eventName) as T[];
  }

  /**
   * Get the last event of a specific type
   */
  getLastEventOfType<T extends DomainEvent>(eventName: string): T | undefined {
    const events = this.getEventsOfType<T>(eventName);
    return events.length > 0 ? events[events.length - 1] : undefined;
  }

  /**
   * Check if any event of type was emitted
   */
  hasEventOfType(eventName: string): boolean {
    return this._events.some((e) => e.eventName === eventName);
  }

  /**
   * Get count of events by type
   */
  countEventsOfType(eventName: string): number {
    return this._events.filter((e) => e.eventName === eventName).length;
  }

  /**
   * Wait for an event of specific type with timeout.
   * Useful for async event processing.
   */
  async waitForEvent(
    eventName: string,
    timeoutMs: number = 5000,
    pollIntervalMs: number = 100
  ): Promise<DomainEvent> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const event = this._events.find((e) => e.eventName === eventName);
      if (event) {
        return event;
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(`Timeout waiting for event: ${eventName}`);
  }

  /**
   * Wait for a specific number of events of a type
   */
  async waitForEventCount(
    eventName: string,
    count: number,
    timeoutMs: number = 5000,
    pollIntervalMs: number = 100
  ): Promise<DomainEvent[]> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const events = this.getEventsOfType(eventName);
      if (events.length >= count) {
        return events;
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(
      `Timeout waiting for ${count} events of type: ${eventName}. Got: ${this.countEventsOfType(eventName)}`
    );
  }

  /**
   * Clear all collected events
   */
  clear(): void {
    this._events = [];
  }

  /**
   * Get summary of all collected events for debugging
   */
  getSummary(): Record<string, number> {
    const summary: Record<string, number> = {};
    for (const event of this._events) {
      summary[event.eventName] = (summary[event.eventName] ?? 0) + 1;
    }
    return summary;
  }
}

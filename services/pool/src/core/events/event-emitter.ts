/**
 * Domain Event Emitter
 *
 * Type-safe event emitter for domain events.
 * Handlers are registered by event name and invoked asynchronously.
 */

import type { DomainEvent } from '../domain';
import { getErrorMessage } from '../../utils/errors';
import logger from '../../utils/logger';

export interface IEventHandler<T extends DomainEvent> {
  handle(event: T): Promise<void>;
}

export interface IEventEmitter {
  /**
   * Register a handler for a specific event type
   */
  on<T extends DomainEvent>(
    eventName: string,
    handler: IEventHandler<T>
  ): void;

  /**
   * Remove a handler
   */
  off(eventName: string, handler: IEventHandler<DomainEvent>): void;

  /**
   * Emit an event to all registered handlers
   */
  emit(event: DomainEvent): Promise<void>;

  /**
   * Emit multiple events
   */
  emitAll(events: DomainEvent[]): Promise<void>;
}

/**
 * In-memory event emitter implementation
 */
export class DomainEventEmitter implements IEventEmitter {
  private handlers = new Map<string, Set<IEventHandler<DomainEvent>>>();

  on<T extends DomainEvent>(
    eventName: string,
    handler: IEventHandler<T>
  ): void {
    if (!this.handlers.has(eventName)) {
      this.handlers.set(eventName, new Set());
    }
    const handlers = this.handlers.get(eventName);
    if (handlers) {
      handlers.add(handler as IEventHandler<DomainEvent>);
    }
    logger.debug(`Event handler registered for: ${eventName}`);
  }

  off(eventName: string, handler: IEventHandler<DomainEvent>): void {
    this.handlers.get(eventName)?.delete(handler);
  }

  async emit(event: DomainEvent): Promise<void> {
    const eventHandlers = this.handlers.get(event.eventName);
    if (!eventHandlers || eventHandlers.size === 0) {
      logger.debug(`No handlers for event: ${event.eventName}`);
      return;
    }

    const handlerPromises = Array.from(eventHandlers).map(async (handler) => {
      try {
        await handler.handle(event);
      } catch (error) {
        const errMsg = getErrorMessage(error);
        logger.error(`Event handler failed for ${event.eventName}: ${errMsg}`);
      }
    });

    await Promise.all(handlerPromises);
  }

  async emitAll(events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      await this.emit(event);
    }
  }
}

/**
 * Prisma Base Repository
 *
 * Generic base class for Prisma-based repositories.
 * Provides common CRUD operations and query helpers.
 */

/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return */

import { PrismaClient } from '@prisma/client';
import { prisma } from './prisma.client';

/**
 * Base repository for Prisma models.
 * Each feature repository extends this with specific domain logic.
 *
 * @typeParam TEntity - Domain entity type
 * @typeParam TWhereInput - Prisma where input type for filtering
 */
export abstract class PrismaBaseRepository<TEntity, TWhereInput = unknown> {
  protected readonly prisma: PrismaClient = prisma;

  /**
   * Get the Prisma model delegate for this repository
   * Each subclass must implement this to return the correct model
   *
   * @example
   * protected get model() { return this.prisma.block; }
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  protected abstract get model(): any;

  /**
   * Transform a persistence record to domain entity
   * Each subclass must implement this mapping
   */
  protected abstract toDomain(record: unknown): TEntity;

  /**
   * Find entity by numeric ID
   */
  async findById(id: number): Promise<TEntity | null> {
    const record = await this.model.findUnique({ where: { id } });
    return record ? this.toDomain(record) : null;
  }

  /**
   * Find multiple entities with optional filtering and pagination
   */
  async findMany(
    where?: TWhereInput,
    options?: {
      take?: number;
      skip?: number;
      orderBy?: unknown;
    }
  ): Promise<TEntity[]> {
    const records = await this.model.findMany({
      where,
      ...options,
    });
    return records.map((r: unknown) => this.toDomain(r));
  }

  /**
   * Count entities matching filter
   */
  count(where?: TWhereInput): Promise<number> {
    return this.model.count({ where });
  }

  /**
   * Check if entity exists matching filter
   */
  async exists(where: TWhereInput): Promise<boolean> {
    const count = await this.model.count({ where });
    return count > 0;
  }
}

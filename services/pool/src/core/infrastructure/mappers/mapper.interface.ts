/**
 * Mapper Interface
 *
 * Generic interface for mapping between domain entities and persistence models.
 * Implements the Anti-Corruption Layer pattern from DDD.
 */

/**
 * Basic mapper interface for bidirectional conversion
 *
 * @typeParam TDomain - Domain entity type
 * @typeParam TPersistence - Prisma model type
 */
export interface IMapper<TDomain, TPersistence> {
  /**
   * Convert persistence model to domain entity
   */
  toDomain(persistence: TPersistence): TDomain;

  /**
   * Convert domain entity to persistence model for updates
   */
  toPersistence(domain: TDomain): Partial<TPersistence>;
}

/**
 * Extended mapper interface with create input support
 *
 * @typeParam TDomain - Domain entity type
 * @typeParam TPersistence - Prisma model type
 * @typeParam TCreateInput - Prisma create input type
 */
export interface ICreateMapper<TDomain, TPersistence, TCreateInput>
  extends IMapper<TDomain, TPersistence> {
  /**
   * Convert domain entity to Prisma create input
   */
  toCreateInput(domain: TDomain): TCreateInput;
}

/**
 * Full CRUD mapper interface
 *
 * @typeParam TDomain - Domain entity type
 * @typeParam TPersistence - Prisma model type
 * @typeParam TCreateInput - Prisma create input type
 * @typeParam TUpdateInput - Prisma update input type
 */
export interface ICrudMapper<TDomain, TPersistence, TCreateInput, TUpdateInput>
  extends ICreateMapper<TDomain, TPersistence, TCreateInput> {
  /**
   * Convert domain entity to Prisma update input
   */
  toUpdateInput(domain: TDomain): TUpdateInput;
}

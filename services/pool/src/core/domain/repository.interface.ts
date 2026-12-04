/**
 * Repository Interface
 *
 * Generic repository interface for aggregate persistence.
 * Implementations handle actual database operations.
 */

export interface IRepository<TEntity, TId> {
  /**
   * Find entity by ID
   */
  findById(id: TId): Promise<TEntity | null>;

  /**
   * Save entity (insert or update)
   */
  save(entity: TEntity): Promise<void>;

  /**
   * Delete entity by ID
   */
  delete(id: TId): Promise<void>;
}

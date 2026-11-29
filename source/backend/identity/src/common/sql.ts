import type { EntityManager } from 'typeorm';

// TypeORM's Postgres driver returns `[rows, rowCount]` for UPDATE/DELETE but plain `rows` for
// INSERT/SELECT; callers always want the rows.
export async function queryRows<T>(manager: EntityManager, sql: string, params: unknown[]): Promise<T[]> {
  const result: unknown = await manager.query(sql, params);
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0] as T[];
  return result as T[];
}

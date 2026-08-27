// Minimal database contract shared by all data drivers (PGlite now, Postgres/Supabase later).

export type SqlParam = string | number | boolean | null | Date | object;

export interface QueryResult<Row> {
  rows: Row[];
  rowCount: number;
}

export interface Queryable {
  query<Row = Record<string, unknown>>(
    sql: string,
    params?: SqlParam[],
  ): Promise<QueryResult<Row>>;

  /** Executes a raw multi-statement SQL script (no parameters). For migrations. */
  exec(sql: string): Promise<void>;
}

export interface Database extends Queryable {
  /** Runs `fn` inside a single transaction. Rolls back on throw. */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
}

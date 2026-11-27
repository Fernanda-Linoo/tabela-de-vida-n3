import fs from 'fs';
import path from 'path';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

/**
 * DatabaseConnection (Singleton)
 * Gerencia o pool de conexões com o PostgreSQL, consultas parametrizadas,
 * transações atômicas (BEGIN / COMMIT / ROLLBACK) e a carga do script.sql.
 */
export class DatabaseConnection {
  private static instance: DatabaseConnection | null = null;
  private readonly pool: Pool;

  private constructor() {
    this.pool = new Pool({
      host: process.env.PGHOST ?? 'localhost',
      port: Number(process.env.PGPORT ?? 5432),
      user: process.env.PGUSER ?? 'postgres',
      password: process.env.PGPASSWORD ?? 'postgres',
      database: process.env.PGDATABASE ?? 'tabela_vida',
      max: 10,
    });
  }

  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  /** Consulta genérica tipada com parâmetros posicionais ($1, $2, ...). */
  public async query<T extends QueryResultRow = any>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    return this.pool.query<T>(sql, params);
  }

  /** Executa o callback dentro de uma transação SQL atômica. */
  public async withTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /** Verifica se o esquema já foi criado (tabela cenarios_analiticos existe). */
  public async isSchemaInitialized(): Promise<boolean> {
    const r = await this.query<{ existe: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'cenarios_analiticos') AS existe`,
    );
    return r.rows[0]?.existe === true;
  }

  /** Aplica um arquivo .sql completo (o script já contém BEGIN/COMMIT). */
  public async executeSqlScript(filePath: string): Promise<void> {
    const sql = fs.readFileSync(path.resolve(filePath), 'utf-8');
    await this.pool.query(sql);
  }

  /** Aplica o script.sql apenas se o esquema ainda não existir. */
  public async ensureSchema(filePath: string): Promise<boolean> {
    if (await this.isSchemaInitialized()) return false;
    await this.executeSqlScript(filePath);
    return true;
  }

  public async ping(): Promise<boolean> {
    try {
      await this.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
    DatabaseConnection.instance = null;
  }
}

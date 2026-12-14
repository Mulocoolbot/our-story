import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';

import * as schema from './schema';

export type Database = NeonHttpDatabase<typeof schema>;

let cachedDb: Database | null = null;
let cachedDatabaseUrl: string | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDb(): Database {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not configured. Check isDatabaseConfigured() before calling getDb().'
    );
  }

  if (!cachedDb || cachedDatabaseUrl !== databaseUrl) {
    const sql = neon(databaseUrl);
    cachedDb = drizzle(sql, { schema });
    cachedDatabaseUrl = databaseUrl;
  }

  return cachedDb;
}

export * from './schema';

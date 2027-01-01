import { defineConfig } from '@adonisjs/lucid';
import env from '#start/env';

// A hosted database comes as one address (`?sslmode=require` turns on TLS). Tests never use it:
// they write, so they only run against the local database that .env.test names.
const url = env.get('NODE_ENV') === 'test' ? undefined : env.get('DATABASE_URL');

const dbConfig = defineConfig({
  connection: 'postgres',
  connections: {
    postgres: {
      client: 'pg',
      connection: url || {
        host: env.get('DB_HOST', 'localhost'),
        port: env.get('DB_PORT', 5432),
        user: env.get('DB_USER', 'mockflow'),
        password: env.get('DB_PASSWORD', ''),
        database: env.get('DB_DATABASE', 'mockflow'),
      },
      // No connections are kept while idle, so a hosted database can go to sleep.
      pool: { min: 0, max: 10 },
      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },
      // database/schema.ts is for development; on a server there is nobody to read it.
      schemaGeneration: { enabled: env.get('NODE_ENV') !== 'production' },
      seeders: {
        paths: ['database/seeders'],
      },
    },
  },
});

export default dbConfig;

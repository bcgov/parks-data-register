import { defineConfig } from 'drizzle-kit';

// Local only: generate migrations from lib/schema.ts and apply them to Docker Postgres.
export default defineConfig({
  dialect: 'postgresql',
  schema: './lib/schema.ts',
  out: './lib/migrations',
  dbCredentials: { url: process.env.DATABASE_URL! }
});

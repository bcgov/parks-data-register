import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { withDb } from '../../lib/db';

// Applies pending migrations from ./migrations. Invoked by the deploy workflow after sam deploy.
export const handler = async () => {
  await withDb((db) => migrate(db, { migrationsFolder: `${process.env.LAMBDA_TASK_ROOT}/migrations` }));
  return 'ok';
};

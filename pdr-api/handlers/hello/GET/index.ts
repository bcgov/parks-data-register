import type { APIGatewayProxyHandler } from 'aws-lambda';
import { withDb } from '../../../lib/db';
import { hello } from '../../../lib/schema';
import { respond } from '../../../lib/respond';

export const handler: APIGatewayProxyHandler = async () => {
  try {
    const rows = await withDb((db) => db.select().from(hello).orderBy(hello.id));
    return respond(200, rows);
  } catch (err) {
    console.error(err);
    return respond(500, { error: 'Internal error' });
  }
};

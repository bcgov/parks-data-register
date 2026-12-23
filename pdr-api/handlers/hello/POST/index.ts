import type { APIGatewayProxyHandler } from 'aws-lambda';
import { withDb } from '../../../lib/db';
import { hello } from '../../../lib/schema';
import { respond } from '../../../lib/respond';

export const handler: APIGatewayProxyHandler = async (event) => {
  // API Gateway passes authorizer context as strings, so a public caller gets "false".
  if (String(event.requestContext.authorizer?.isAdmin) !== 'true') {
    return respond(403, { error: 'Forbidden' });
  }

  try {
    const { name } = JSON.parse(event.body || '{}');
    if (typeof name !== 'string' || !name) {
      return respond(400, { error: 'Missing name' });
    }

    const [row] = await withDb((db) => db.insert(hello).values({ name }).returning());
    return respond(201, row);
  } catch (err) {
    console.error(err);
    return respond(500, { error: 'Internal error' });
  }
};

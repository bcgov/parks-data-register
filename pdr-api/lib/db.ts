import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';

type Credentials = { username: string; password: string };
let credentials: Promise<Credentials> | undefined;

// Cached per Lambda container; cleared after a password rotation.
function getCredentials(): Promise<Credentials> {
  credentials ??= new SecretsManagerClient()
    .send(new GetSecretValueCommand({ SecretId: process.env.DB_SECRET_ARN }))
    .then(({ SecretString }) => JSON.parse(SecretString!))
    .catch((err) => {
      credentials = undefined;
      throw err;
    });
  return credentials;
}

// One connection per call, closed before returning. Lambda freezes timers between
// invocations, so a pooled idle connection could stay open and keep Aurora awake.
// ssl: true needs NODE_EXTRA_CA_CERTS=/var/runtime/ca-cert.pem to verify the RDS certificate.
async function run<T>(fn: (db: NodePgDatabase) => Promise<T>): Promise<T> {
  const { username, password } = await getCredentials();
  const client = new Client({ host: process.env.DB_HOST, database: process.env.DB_NAME, user: username, password, ssl: true });
  // pg emits 'error' if the connection drops between queries. Unhandled, that crashes
  // the Lambda, so keep the error and fail this call instead.
  let dropped: unknown;
  client.on('error', (err) => (dropped ??= err));
  try {
    await client.connect();
    const result = await fn(drizzle(client));
    if (dropped) throw dropped;
    return result;
  } finally {
    await client.end().catch(() => {});
  }
}

const isAuthFailure = (err: any) => err?.code === '28P01';

// RDS rotates the master password (every 7 days by default). If the cached password
// is rejected, re-read the secret and retry once.
export async function withDb<T>(fn: (db: NodePgDatabase) => Promise<T>): Promise<T> {
  try {
    return await run(fn);
  } catch (err) {
    if (!isAuthFailure(err)) throw err;
    credentials = undefined;
    return run(fn);
  }
}

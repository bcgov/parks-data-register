import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { Pool } from 'pg';

let pool: Pool | undefined;

// One pool per Lambda container. Idle connections close after 10s (pg default),
// so a warm Lambda doesn't keep the cluster from auto-pausing.
async function connect(): Promise<Pool> {
  const { SecretString } = await new SecretsManagerClient().send(
    new GetSecretValueCommand({ SecretId: process.env.DB_SECRET_ARN })
  );
  const { username, password } = JSON.parse(SecretString!);
  pool = new Pool({ host: process.env.DB_HOST, database: process.env.DB_NAME, user: username, password, ssl: true, max: 1 });
  pool.on('error', reset);
  return pool;
}

function reset() {
  pool?.end().catch(() => {});
  pool = undefined;
}

const isAuthFailure = (err: any) => err?.code === '28P01';

// RDS rotates the master password (every 7 days by default). If a warm container's
// cached password is rejected, re-read the secret and retry once.
export async function withDb<T>(fn: (pool: Pool) => Promise<T>): Promise<T> {
  try {
    return await fn(pool ?? (await connect()));
  } catch (err) {
    if (!isAuthFailure(err)) throw err;
    reset();
    return fn(await connect());
  }
}

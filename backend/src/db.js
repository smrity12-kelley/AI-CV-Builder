import { readFileSync } from 'node:fs';
import pg from 'pg';
const { Pool } = pg;

const sslParameters = ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'sslpassword', 'uselibpqcompat', 'sslnegotiation'];

export function createPoolConfig(environment = process.env) {
  const connectionString = environment.DATABASE_URL;
  const sslEnabled = environment.NODE_ENV === 'production' || environment.DATABASE_SSL === 'true';
  if (!connectionString) return { connectionString, ssl: undefined };
  if (!sslEnabled) {
    try {
      const databaseUrl = new URL(connectionString);
      if (databaseUrl.searchParams.get('sslmode') === 'no-verify' || databaseUrl.searchParams.get('ssl') === '0') {
        for (const parameter of sslParameters) databaseUrl.searchParams.delete(parameter);
        return { connectionString: databaseUrl.toString(), ssl: undefined };
      }
    } catch {
      return { connectionString, ssl: undefined };
    }
    return { connectionString, ssl: undefined };
  }

  const databaseUrl = new URL(connectionString);
  const ssl = { rejectUnauthorized: true };
  const caCertificate = environment.DATABASE_CA_CERT?.replace(/\\n/g, '\n');
  const caPath = databaseUrl.searchParams.get('sslrootcert');

  if (caCertificate) {
    ssl.ca = caCertificate;
  } else if (caPath) {
    ssl.ca = readFileSync(caPath, 'utf8');
  }

  for (const [parameter, option] of [['sslcert', 'cert'], ['sslkey', 'key']]) {
    const path = databaseUrl.searchParams.get(parameter);
    if (path) ssl[option] = readFileSync(path, 'utf8');
  }

  const passphrase = databaseUrl.searchParams.get('sslpassword');
  if (passphrase) ssl.passphrase = passphrase;

  for (const parameter of sslParameters) databaseUrl.searchParams.delete(parameter);

  return { connectionString: databaseUrl.toString(), ssl };
}

if (!process.env.DATABASE_URL) console.warn('DATABASE_URL is not configured. Database routes will not work until you configure it.');
export const pool = new Pool(createPoolConfig());
pool.on('error', (err) => console.error('Unexpected PostgreSQL pool error:', err.message));

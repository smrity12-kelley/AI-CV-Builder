import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { createPoolConfig } from '../src/db.js';

test('local development keeps PostgreSQL SSL optional by default', () => {
  const config = createPoolConfig({
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/app'
  });

  assert.equal(config.ssl, undefined);
});

test('local development can opt into certificate-verified PostgreSQL SSL', () => {
  const config = createPoolConfig({
    NODE_ENV: 'development',
    DATABASE_SSL: 'true',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/app'
  });
  const client = new pg.Client(config);

  assert.equal(client.connectionParameters.ssl.rejectUnauthorized, true);
});

test('production always verifies TLS, ignoring insecure URL SSL overrides', () => {
  const config = createPoolConfig({
    NODE_ENV: 'production',
    DATABASE_SSL: 'false',
    DATABASE_URL: 'postgresql://user:pass@db.example.test/app?sslmode=no-verify&ssl=0'
  });
  const client = new pg.Client(config);

  assert.equal(client.connectionParameters.ssl.rejectUnauthorized, true);
  assert.equal(new URL(config.connectionString).searchParams.has('sslmode'), false);
  assert.equal(new URL(config.connectionString).searchParams.has('ssl'), false);
});

test('verified TLS accepts a trusted CA from the environment', () => {
  const ca = '-----BEGIN CERTIFICATE-----\\ntrusted-ca\\n-----END CERTIFICATE-----';
  const config = createPoolConfig({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://user:pass@db.example.test/app',
    DATABASE_CA_CERT: ca
  });
  const client = new pg.Client(config);

  assert.equal(client.connectionParameters.ssl.rejectUnauthorized, true);
  assert.equal(client.connectionParameters.ssl.ca, ca.replace(/\\n/g, '\n'));
});

test('local development strips insecure sslmode=no-verify from connection string', () => {
  const config = createPoolConfig({
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/app?sslmode=no-verify'
  });

  assert.equal(config.ssl, undefined);
  assert.equal(new URL(config.connectionString).searchParams.has('sslmode'), false);
});

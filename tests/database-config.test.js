import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabase } from '../src/config/database.js';
import { readConfig } from '../src/config/env.js';

test('readConfig normaliza quebras de linha escapadas no certificado CA', () => {
  const config = readConfig({
    SUPABASE_DB_CA_CERT: '  -----BEGIN CERTIFICATE-----\\nTEST\\n-----END CERTIFICATE-----  ',
  });

  assert.equal(
    config.databaseCaCert,
    '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----',
  );
});

test('readConfig reconstitui um bloco PEM cujo corpo chegou em uma única linha', () => {
  const body = 'A'.repeat(65);
  const config = readConfig({
    SUPABASE_DB_CA_CERT: `-----BEGIN CERTIFICATE-----${body}-----END CERTIFICATE-----`,
  });

  assert.equal(
    config.databaseCaCert,
    `-----BEGIN CERTIFICATE-----\n${'A'.repeat(64)}\nA\n-----END CERTIFICATE-----`,
  );
});

test('createDatabase usa a CA e mantém a verificação do certificado TLS', async () => {
  const databaseCaCert = '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----';
  const database = createDatabase({
    databaseUrl: 'postgres://user:pass@127.0.0.1:5432/sgmi_test',
    databaseCaCert,
  });

  try {
    assert.equal(database.options.dialectOptions.ssl.ca, databaseCaCert);
    assert.equal(database.options.dialectOptions.ssl.rejectUnauthorized, true);
  } finally {
    await database.close();
  }
});

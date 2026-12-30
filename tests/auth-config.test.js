import assert from 'node:assert/strict';
import test from 'node:test';
import { getSetupStatus, readConfig } from '../src/config/env.js';
import { createDatabase } from '../src/config/database.js';

test('configuração mínima continua inicializável sem credenciais de Auth/banco ou SESSION_SECRET', () => {
  const config = readConfig({});
  assert.equal(config.supabaseUrl, null);
  assert.equal(config.supabaseAnonKey, null);
  assert.equal(config.databaseUrl, null);
  assert.equal(config.initialAdminEmail, null);
  assert.equal(config.sessionSecret, undefined);
  assert.deepEqual(getSetupStatus(config), { databaseConfigured: false, supabaseAuthConfigured: false });
  assert.equal(createDatabase(config), null);
});

test('INITIAL_ADMIN_EMAIL é lido somente do ambiente e não normalizado na configuração', () => {
  const config = readConfig({ INITIAL_ADMIN_EMAIL: '  First.Admin@example.test  ', APP_PUBLIC_ORIGIN: 'https://sgmi.example.test' });
  assert.equal(config.initialAdminEmail, 'First.Admin@example.test');
  assert.equal(config.appPublicOrigin, 'https://sgmi.example.test');
});

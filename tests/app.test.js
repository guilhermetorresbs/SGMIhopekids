import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';

const TEST_CONFIG = { port: 3000, nodeEnv: 'test', databaseUrl: null, databaseCaCert: null, supabaseUrl: null, supabaseAnonKey: null, appPublicOrigin: null };

async function withServer(run) {
  const server = createApp({ config: TEST_CONFIG }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('GET / mostra o estado inicial sem valores financeiros fictícios', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl);
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.match(html, /Sistema Financeiro Hope Kids/);
    assert.match(html, /O banco não está conectado/i);
    assert.doesNotMatch(html, /R\$\s*[0-9]/);
  });
});

test('GET /health responde sem consultar o banco', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });
});

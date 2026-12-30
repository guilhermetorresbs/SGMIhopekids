import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { sameOrigin } from '../src/middleware/csrf.js';

const CONFIG = { appPublicOrigin: null };
const TEST_CONFIG = { port: 3000, nodeEnv: 'test', databaseUrl: null, databaseCaCert: null, supabaseUrl: null, supabaseAnonKey: null, appPublicOrigin: null };

async function withServer(app, run) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try { await run(baseUrl); } finally {
    server.close();
    await once(server, 'close');
  }
}

test('Origin null usa Referer same-origin e continua rejeitando origem ausente', () => {
  const request = (headers) => ({ headers, get: (name) => headers[name.toLowerCase()] });
  const previewHeaders = {
    'x-forwarded-host': 'sgmi-preview.manus.computer',
    'x-forwarded-proto': 'https',
    origin: 'null',
    referer: 'https://sgmi-preview.manus.computer/login',
  };
  assert.equal(sameOrigin(request(previewHeaders), CONFIG), true);
  assert.equal(sameOrigin(request({ ...previewHeaders, referer: undefined }), CONFIG), false);
});

test('painel abre diretamente pelo link, sem exigir Auth nem mostrar dados fictícios', async () => {
  const app = createApp({ config: TEST_CONFIG });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/app`);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /Sistema Financeiro Hope Kids/);
    assert.match(html, /Sem login/);
    assert.match(html, /qualquer pessoa que obtiver este endereço/i);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.match(response.headers.getSetCookie().join(';'), /hope_kids_csrf=/);
    assert.match(html, /O banco não está conectado/i);
  });
});

test('página inicial está disponível e a saúde permanece acessível sem credenciais', async () => {
  const app = createApp({ config: TEST_CONFIG });
  await withServer(app, async (baseUrl) => {
    const [home, health, routes] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/health`),
      fetch(`${baseUrl}/manus-routes.json`),
    ]);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.match(homeHtml, /Sistema Financeiro Hope Kids/);
    assert.match(homeHtml, /O banco não está conectado/i);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });
    assert.equal(routes.status, 200);
    assert.deepEqual((await routes.json()).routes.map(({ path }) => path), ['/', '/app', '/movimentacoes', '/movimentacoes/nova', '/categorias', '/categorias/nova', '/eventos', '/eventos/novo', '/relatorios', '/health']);
  });
});

test('rotas antigas de login e cadastro levam ao painel; callback e área administrativa não são montados', async () => {
  const app = createApp({ config: TEST_CONFIG });
  await withServer(app, async (baseUrl) => {
    for (const path of ['/login', '/cadastro', '/acesso/pendente', '/acesso/suspenso']) {
      const response = await fetch(`${baseUrl}${path}`, { redirect: 'manual' });
      assert.equal(response.status, 303, `${path} deve redirecionar`);
      assert.equal(response.headers.get('location'), '/app');
    }
    for (const path of ['/auth/callback', '/admin/usuarios']) {
      const response = await fetch(`${baseUrl}${path}`, { redirect: 'manual' });
      assert.equal(response.status, 404, `${path} não deve estar ativa`);
    }
    const loginPost = await fetch(`${baseUrl}/login`, { method: 'POST', body: 'email=a&senha=b' });
    assert.equal(loginPost.status, 404);
    const csrfRejected = await fetch(`${baseUrl}/categorias`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=Vendas&direction=income' });
    assert.equal(csrfRejected.status, 403);
    assert.equal((await fetch(`${baseUrl}/categorias`)).status, 503);
  });
});

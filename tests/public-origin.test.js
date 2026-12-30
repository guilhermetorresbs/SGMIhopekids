import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicOrigin } from '../src/config/supabase.js';

function request(headers = {}) {
  return { headers, get(name) { return headers[name.toLowerCase()]; } };
}

test('usa origem explícita configurada, se for uma origem válida', () => {
  assert.equal(getPublicOrigin(request({ host: 'internal:3000' }), { appPublicOrigin: 'https://app.example.org' }), 'https://app.example.org');
});

test('usa host público documentado do Preview sem incorporar o Host interno', () => {
  assert.equal(getPublicOrigin(request({
    host: '127.0.0.1:3000',
    'x-forwarded-host': 'dynamic-preview.us5.manus.computer',
    'x-forwarded-proto': 'https',
  }), {}), 'https://dynamic-preview.us5.manus.computer');
});

test('publicado usa X-Original-Host validado e HTTPS padrão de borda', () => {
  assert.equal(getPublicOrigin(request({ host: 'internal:3000', 'x-original-host': 'hope.example.org' }), {}), 'https://hope.example.org');
});

test('não usa Host interno de preview nem valores de forwarded ambíguos', () => {
  assert.equal(getPublicOrigin(request({ host: 'internal-service:3000', 'x-forwarded-host': 'attacker.test' }), {}), null);
  assert.equal(getPublicOrigin(request({ host: 'internal-service:3000', 'x-forwarded-host': 'safe.us5.manus.computer,attacker.test' }), {}), null);
});

test('aceita Host direto somente em loopback HTTP local', () => {
  assert.equal(getPublicOrigin(request({ host: 'localhost:3000' }), {}), 'http://localhost:3000');
  assert.equal(getPublicOrigin(request({ host: 'internal-service:3000' }), {}), null);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { centsInput, formatCents, parseCents } from '../src/services/money.js';

test('converte e formata moeda sem aritmética de ponto flutuante', () => {
  assert.equal(parseCents('1234,56'), '123456');
  assert.equal(parseCents('0.01'), '1');
  assert.equal(formatCents('9007199254740991'), 'R$ 90.071.992.547.409,91');
  assert.equal(centsInput('123456'), '1234.56');
});

test('rejeita valores vazios, negativos, sem centavos exatos ou acima do limite', () => {
  for (const value of ['', '-1', '1.001', '1e3', '01.00', '90000000000000.01']) {
    assert.throws(() => parseCents(value));
  }
  assert.throws(() => parseCents(''));
  assert.equal(parseCents('0', { allowZero: true }), '0');
});

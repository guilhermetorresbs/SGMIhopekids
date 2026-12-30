import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuthRepository, normalizeEmail } from '../src/services/auth-repository.js';

function fakeDatabase(initialProfiles = []) {
  const asModel = (profile) => ({ ...profile, async update(changes) { Object.assign(this, changes); return this; } });
  const profiles = new Map(initialProfiles.map((profile) => [profile.id, asModel(profile)]));
  const audits = [];
  let locks = 0;
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const sequelize = {
    async transaction(callback) { return callback(transaction); },
    async query(sql) { assert.match(sql, /pg_advisory_xact_lock/); locks += 1; },
  };
  const UserProfile = {
    async findByPk(id) { return profiles.get(id) ?? null; },
    async findOne({ where }) {
      return [...profiles.values()].find((profile) => Object.entries(where).every(([key, value]) => profile[key] === value)) ?? null;
    },
    async findAll({ where }) { return [...profiles.values()].filter((profile) => Object.entries(where).every(([key, value]) => profile[key] === value)); },
    async create(values) {
      const model = { ...values, async update(changes) { Object.assign(this, changes); return this; } };
      profiles.set(model.id, model);
      return model;
    },
  };
  const AuditLog = { async create(values) { audits.push(values); return values; } };
  return { repository: createAuthRepository({ sequelize, UserProfile, AuditLog, now: () => new Date('2026-05-20T12:00:00.000Z') }), profiles, audits, get locks() { return locks; } };
}

const ADMIN_USER = {
  id: 'ac3c6d59-2a17-436a-805d-dcf2e8a86117',
  email: ' first.admin@EXAMPLE.test ',
  email_confirmed_at: '2026-05-20T12:00:00.000Z',
  user_metadata: { full_name: 'First Admin' },
};

test('normaliza e-mail sem espaços laterais e sem diferenciar maiúsculas', () => {
  assert.equal(normalizeEmail('  Admin@Example.Test  '), 'admin@example.test');
});

test('bootstrap do primeiro administrador requer identidade confirmada e grava perfil/auditoria junto', async () => {
  const db = fakeDatabase();
  const profile = await db.repository.ensureProfileAndBootstrap(ADMIN_USER, 'FIRST.ADMIN@example.test');
  assert.equal(profile.role, 'admin');
  assert.equal(profile.status, 'active');
  assert.equal(profile.approvedBy, null);
  assert.equal(profile.approvedAt.toISOString(), '2026-05-20T12:00:00.000Z');
  assert.equal(db.locks, 1);
  assert.equal(db.audits.length, 1);
  assert.equal(db.audits[0].action, 'admin_bootstrap');
  assert.deepEqual(db.audits[0].changes, { role: 'admin', status: 'active', source: 'initial_admin_bootstrap' });
});

test('bootstrap nunca roda para e-mail não coincidente ou identidade sem confirmação', async () => {
  const db = fakeDatabase();
  const unconfirmed = { ...ADMIN_USER, email_confirmed_at: null, confirmed_at: null };
  const pending = await db.repository.ensureProfileAndBootstrap(unconfirmed, 'first.admin@example.test');
  assert.equal(pending.status, 'pending');
  assert.equal(db.locks, 0);
  assert.equal(db.audits.length, 0);

  const other = await db.repository.ensureProfileAndBootstrap({ ...ADMIN_USER, id: 'da56e313-6f78-4d9a-9f07-6d71ea8ef2d6', email: 'someone@example.test' }, 'first.admin@example.test');
  assert.equal(other.role, 'viewer');
  assert.equal(other.status, 'pending');
  assert.equal(db.locks, 0);
});

test('qualquer perfil admin bloqueia bootstrap mesmo se suspenso e sem lock', async () => {
  const otherAdmin = { id: '8bbb5c95-8ad0-46c6-852b-c5dc59e06bf7', role: 'admin', status: 'suspended' };
  const db = fakeDatabase([otherAdmin]);
  const profile = await db.repository.ensureProfileAndBootstrap(ADMIN_USER, 'first.admin@example.test');
  assert.equal(profile.role, 'viewer');
  assert.equal(profile.status, 'pending');
  assert.equal(db.locks, 0);
  assert.equal(db.audits.length, 0);
});

test('aprovação exige admin ativo, limita função e audita dentro da transação', async () => {
  const actorId = '2a7d0ad6-4e4f-4ddb-92f1-625b8fb29bad';
  const targetId = 'f846591b-3b3d-4ca4-b526-390aec508df8';
  const db = fakeDatabase([
    { id: actorId, role: 'admin', status: 'active' },
    { id: targetId, role: 'viewer', status: 'pending', approvedBy: null, approvedAt: null },
  ]);
  const result = await db.repository.approvePending({ actorId, targetId, role: 'treasurer' });
  assert.equal(result.status, 'approved');
  assert.equal(db.profiles.get(targetId).role, 'treasurer');
  assert.equal(db.profiles.get(targetId).status, 'active');
  assert.equal(db.profiles.get(targetId).approvedBy, actorId);
  assert.equal(db.audits.length, 1);
  assert.equal(db.audits[0].actorId, actorId);
  assert.equal(db.audits[0].entityId, targetId);
  assert.deepEqual(db.audits[0].changes, { role: 'treasurer', status: 'active' });

  assert.deepEqual(await db.repository.approvePending({ actorId, targetId, role: 'admin' }), { status: 'invalid_role' });
  assert.equal(db.audits.length, 1);
});

test('perfil que deixou de estar pendente não pode ser aprovado novamente', async () => {
  const db = fakeDatabase([
    { id: 'active-admin', role: 'admin', status: 'active' },
    { id: 'already-active', role: 'viewer', status: 'active' },
  ]);
  const result = await db.repository.approvePending({ actorId: 'active-admin', targetId: 'already-active', role: 'viewer' });
  assert.equal(result.status, 'not_pending');
  assert.equal(db.audits.length, 0);
});

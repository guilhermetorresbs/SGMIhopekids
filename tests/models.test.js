import assert from 'node:assert/strict';
import test from 'node:test';
import { Sequelize } from 'sequelize';
import { initializeModels } from '../src/models/index.js';

test('define os cinco modelos do esquema financeiro sem sincronizar o banco', async () => {
  const sequelize = new Sequelize('postgres://user:pass@127.0.0.1:5432/sgmi_test', { logging: false });
  try {
    const models = initializeModels(sequelize);
    assert.deepEqual(Object.keys(models).sort(), [
      'AuditLog', 'Category', 'Event', 'FinancialTransaction', 'UserProfile',
    ]);
    assert.equal(models.UserProfile.rawAttributes.status.defaultValue, 'pending');
    assert.equal(models.UserProfile.rawAttributes.role.defaultValue, 'viewer');
    assert.equal(models.FinancialTransaction.rawAttributes.amountCents.type.toString(), 'BIGINT');
    assert.equal(models.Event.rawAttributes.budgetCents.type.toString(), 'BIGINT');
    assert.equal(models.FinancialTransaction.rawAttributes.eventId.allowNull, true);
    assert.equal(models.Category.rawAttributes.createdBy.allowNull, true);
    assert.equal(models.Event.rawAttributes.createdBy.allowNull, true);
    assert.equal(models.FinancialTransaction.rawAttributes.createdBy.allowNull, true);
    assert.equal(models.AuditLog.rawAttributes.actorId.allowNull, true);
    assert.equal(models.AuditLog.options.timestamps, false);
  } finally {
    await sequelize.close();
  }
});

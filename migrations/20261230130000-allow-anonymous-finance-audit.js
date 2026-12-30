import { DataTypes } from 'sequelize';

export async function up({ queryInterface }) {
  const { sequelize } = queryInterface;
  await sequelize.transaction(async (transaction) => {
    for (const [table, column] of [
      ['categories', 'created_by'],
      ['events', 'created_by'],
      ['financial_transactions', 'created_by'],
      ['audit_logs', 'actor_id'],
    ]) {
      await queryInterface.changeColumn(table, column, { type: DataTypes.UUID, allowNull: true }, { transaction });
    }
    await sequelize.query('ALTER TABLE "financial_transactions" DROP CONSTRAINT "financial_transactions_void_consistency_check"', { transaction });
    await sequelize.query(`
      ALTER TABLE "financial_transactions"
      ADD CONSTRAINT "financial_transactions_void_consistency_check"
      CHECK (
        ("status" = 'voided' AND "voided_at" IS NOT NULL AND "void_reason" IS NOT NULL)
        OR
        ("status" <> 'voided' AND "voided_at" IS NULL AND "voided_by" IS NULL AND "void_reason" IS NULL)
      )
    `, { transaction });
  });
}

export async function down({ queryInterface }) {
  const { sequelize } = queryInterface;
  await sequelize.transaction(async (transaction) => {
    await sequelize.query('ALTER TABLE "financial_transactions" DROP CONSTRAINT "financial_transactions_void_consistency_check"', { transaction });
    await sequelize.query(`
      ALTER TABLE "financial_transactions"
      ADD CONSTRAINT "financial_transactions_void_consistency_check"
      CHECK (
        ("status" = 'voided' AND "voided_at" IS NOT NULL AND "voided_by" IS NOT NULL AND "void_reason" IS NOT NULL)
        OR
        ("status" <> 'voided' AND "voided_at" IS NULL AND "voided_by" IS NULL AND "void_reason" IS NULL)
      )
    `, { transaction });
    for (const [table, column] of [
      ['categories', 'created_by'],
      ['events', 'created_by'],
      ['financial_transactions', 'created_by'],
      ['audit_logs', 'actor_id'],
    ]) {
      await queryInterface.changeColumn(table, column, { type: DataTypes.UUID, allowNull: false }, { transaction });
    }
  });
}

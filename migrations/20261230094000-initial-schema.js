import { DataTypes, Sequelize } from 'sequelize';

const timestamp = () => ({
  type: DataTypes.DATE,
  allowNull: false,
  defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
});

const uuidPrimaryKey = () => ({
  type: DataTypes.UUID,
  allowNull: false,
  primaryKey: true,
  defaultValue: Sequelize.literal('gen_random_uuid()'),
});

export async function up({ queryInterface }) {
  const { sequelize } = queryInterface;

  await sequelize.transaction(async (transaction) => {
    await queryInterface.createTable('user_profiles', {
      id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true,
        references: { model: { tableName: 'users', schema: 'auth' }, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      full_name: { type: DataTypes.STRING(120), allowNull: false },
      email: { type: DataTypes.STRING(320), allowNull: false, unique: true },
      role: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'viewer' },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending' },
      approved_by: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'user_profiles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      approved_at: { type: DataTypes.DATE, allowNull: true },
      created_at: timestamp(),
      updated_at: timestamp(),
    }, { transaction });

    await queryInterface.createTable('categories', {
      id: uuidPrimaryKey(),
      name: { type: DataTypes.STRING(80), allowNull: false },
      direction: { type: DataTypes.STRING(10), allowNull: false },
      color: { type: DataTypes.STRING(20), allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'user_profiles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      created_at: timestamp(),
      updated_at: timestamp(),
    }, { transaction });

    await queryInterface.createTable('events', {
      id: uuidPrimaryKey(),
      name: { type: DataTypes.STRING(120), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      starts_on: { type: DataTypes.DATEONLY, allowNull: false },
      ends_on: { type: DataTypes.DATEONLY, allowNull: true },
      budget_cents: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'planned' },
      created_by: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'user_profiles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      created_at: timestamp(),
      updated_at: timestamp(),
    }, { transaction });

    await queryInterface.createTable('financial_transactions', {
      id: uuidPrimaryKey(),
      direction: { type: DataTypes.STRING(10), allowNull: false },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'confirmed' },
      transaction_date: { type: DataTypes.DATEONLY, allowNull: false },
      amount_cents: { type: DataTypes.BIGINT, allowNull: false },
      description: { type: DataTypes.STRING(240), allowNull: false },
      category_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'categories', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      event_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'events', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      receipt_key: { type: DataTypes.STRING(512), allowNull: true },
      created_by: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'user_profiles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      voided_by: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'user_profiles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      voided_at: { type: DataTypes.DATE, allowNull: true },
      void_reason: { type: DataTypes.STRING(240), allowNull: true },
      created_at: timestamp(),
      updated_at: timestamp(),
    }, { transaction });

    await queryInterface.createTable('audit_logs', {
      id: uuidPrimaryKey(),
      actor_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'user_profiles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      action: { type: DataTypes.STRING(30), allowNull: false },
      entity_type: { type: DataTypes.STRING(40), allowNull: false },
      entity_id: { type: DataTypes.UUID, allowNull: false },
      changes: { type: DataTypes.JSONB, allowNull: true },
      created_at: timestamp(),
    }, { transaction });

    const checks = [
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_role_check" CHECK ("role" IN ('admin', 'treasurer', 'viewer'))`,
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_status_check" CHECK ("status" IN ('pending', 'active', 'suspended'))`,
      `ALTER TABLE "categories" ADD CONSTRAINT "categories_direction_check" CHECK ("direction" IN ('income', 'expense'))`,
      `ALTER TABLE "categories" ADD CONSTRAINT "categories_name_direction_uq" UNIQUE ("name", "direction")`,
      `ALTER TABLE "events" ADD CONSTRAINT "events_status_check" CHECK ("status" IN ('planned', 'active', 'completed', 'cancelled'))`,
      `ALTER TABLE "events" ADD CONSTRAINT "events_budget_nonnegative_check" CHECK ("budget_cents" >= 0)`,
      `ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_direction_check" CHECK ("direction" IN ('income', 'expense'))`,
      `ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_status_check" CHECK ("status" IN ('pending', 'confirmed', 'voided'))`,
      `ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_amount_positive_check" CHECK ("amount_cents" > 0)`,
      `ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_void_consistency_check" CHECK (("status" = 'voided' AND "voided_at" IS NOT NULL AND "voided_by" IS NOT NULL AND "void_reason" IS NOT NULL) OR ("status" <> 'voided' AND "voided_at" IS NULL AND "voided_by" IS NULL AND "void_reason" IS NULL))`,
    ];

    for (const sql of checks) {
      await sequelize.query(sql, { transaction });
    }

    await queryInterface.addIndex('user_profiles', ['status'], { name: 'user_profiles_status_idx', transaction });
    await queryInterface.addIndex('financial_transactions', ['transaction_date', 'status'], { name: 'financial_transactions_date_status_idx', transaction });
    await queryInterface.addIndex('financial_transactions', ['category_id'], { name: 'financial_transactions_category_idx', transaction });
    await queryInterface.addIndex('financial_transactions', ['event_id'], { name: 'financial_transactions_event_idx', transaction });
    await queryInterface.addIndex('financial_transactions', ['created_by'], { name: 'financial_transactions_creator_idx', transaction });
    await queryInterface.addIndex('audit_logs', ['entity_type', 'entity_id', 'created_at'], { name: 'audit_logs_entity_time_idx', transaction });
  });
}

export async function down({ queryInterface }) {
  const { sequelize } = queryInterface;

  await sequelize.transaction(async (transaction) => {
    for (const table of ['audit_logs', 'financial_transactions', 'events', 'categories', 'user_profiles']) {
      await queryInterface.dropTable(table, { transaction });
    }
  });
}

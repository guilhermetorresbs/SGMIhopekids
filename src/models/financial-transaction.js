import { DataTypes } from 'sequelize';

export function defineFinancialTransaction(sequelize) {
  return sequelize.define('FinancialTransaction', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    direction: {
      type: DataTypes.STRING(10),
      allowNull: false,
      validate: { isIn: [['income', 'expense']] },
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'confirmed',
      validate: { isIn: [['pending', 'confirmed', 'voided']] },
    },
    transactionDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'transaction_date',
    },
    amountCents: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: 'amount_cents',
      comment: 'Inteiro positivo em centavos; evitar conversão para ponto flutuante.',
    },
    description: {
      type: DataTypes.STRING(240),
      allowNull: false,
    },
    categoryId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'category_id',
    },
    eventId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'event_id',
    },
    receiptKey: {
      type: DataTypes.STRING(512),
      allowNull: true,
      field: 'receipt_key',
      comment: 'Identificador de arquivo privado; não armazenar URL pública.',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'created_by',
    },
    voidedBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'voided_by',
    },
    voidedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'voided_at',
    },
    voidReason: {
      type: DataTypes.STRING(240),
      allowNull: true,
      field: 'void_reason',
    },
  }, {
    tableName: 'financial_transactions',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['transaction_date', 'status'], name: 'financial_transactions_date_status_idx' },
      { fields: ['category_id'], name: 'financial_transactions_category_idx' },
      { fields: ['event_id'], name: 'financial_transactions_event_idx' },
      { fields: ['created_by'], name: 'financial_transactions_creator_idx' },
    ],
  });
}

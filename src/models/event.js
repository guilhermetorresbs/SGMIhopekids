import { DataTypes } from 'sequelize';

export function defineEvent(sequelize) {
  return sequelize.define('Event', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    startsOn: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'starts_on',
    },
    endsOn: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      field: 'ends_on',
    },
    budgetCents: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
      field: 'budget_cents',
      validate: { min: 0 },
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'planned',
      validate: { isIn: [['planned', 'active', 'completed', 'cancelled']] },
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'created_by',
    },
  }, {
    tableName: 'events',
    underscored: true,
    timestamps: true,
  });
}

import { DataTypes } from 'sequelize';

export function defineCategory(sequelize) {
  return sequelize.define('Category', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    direction: {
      type: DataTypes.STRING(10),
      allowNull: false,
      validate: { isIn: [['income', 'expense']] },
    },
    color: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'created_by',
    },
  }, {
    tableName: 'categories',
    underscored: true,
    timestamps: true,
    indexes: [{ unique: true, fields: ['name', 'direction'], name: 'categories_name_direction_uq' }],
  });
}

import { DataTypes } from 'sequelize';

export function defineUserProfile(sequelize) {
  return sequelize.define('UserProfile', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      comment: 'Mesmo UUID de auth.users.id; gerado pelo Supabase Auth.',
    },
    fullName: {
      type: DataTypes.STRING(120),
      allowNull: false,
      field: 'full_name',
    },
    email: {
      type: DataTypes.STRING(320),
      allowNull: false,
      unique: true,
    },
    role: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'viewer',
      validate: { isIn: [['admin', 'treasurer', 'viewer']] },
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pending',
      validate: { isIn: [['pending', 'active', 'suspended']] },
    },
    approvedBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'approved_by',
    },
    approvedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'approved_at',
    },
  }, {
    tableName: 'user_profiles',
    underscored: true,
    timestamps: true,
  });
}

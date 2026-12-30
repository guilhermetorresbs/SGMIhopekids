import { DataTypes } from 'sequelize';

export function defineAuditLog(sequelize) {
  return sequelize.define('AuditLog', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    actorId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'actor_id',
    },
    action: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    entityType: {
      type: DataTypes.STRING(40),
      allowNull: false,
      field: 'entity_type',
    },
    entityId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'entity_id',
    },
    changes: {
      type: DataTypes.JSONB,
      allowNull: true,
      comment: 'Metadados mínimos; nunca incluir senha, token ou segredo.',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  }, {
    tableName: 'audit_logs',
    underscored: true,
    timestamps: false,
    indexes: [{ fields: ['entity_type', 'entity_id', 'created_at'], name: 'audit_logs_entity_time_idx' }],
  });
}

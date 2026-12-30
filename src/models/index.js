import { defineUserProfile } from './user-profile.js';
import { defineCategory } from './category.js';
import { defineEvent } from './event.js';
import { defineFinancialTransaction } from './financial-transaction.js';
import { defineAuditLog } from './audit-log.js';

export function initializeModels(sequelize) {
  const UserProfile = defineUserProfile(sequelize);
  const Category = defineCategory(sequelize);
  const Event = defineEvent(sequelize);
  const FinancialTransaction = defineFinancialTransaction(sequelize);
  const AuditLog = defineAuditLog(sequelize);

  UserProfile.hasMany(UserProfile, { as: 'approvedProfiles', foreignKey: 'approvedBy' });
  UserProfile.belongsTo(UserProfile, { as: 'approver', foreignKey: 'approvedBy' });

  UserProfile.hasMany(Category, { as: 'categoriesCreated', foreignKey: 'createdBy' });
  Category.belongsTo(UserProfile, { as: 'creator', foreignKey: 'createdBy' });
  UserProfile.hasMany(Event, { as: 'eventsCreated', foreignKey: 'createdBy' });
  Event.belongsTo(UserProfile, { as: 'creator', foreignKey: 'createdBy' });

  UserProfile.hasMany(FinancialTransaction, { as: 'transactionsCreated', foreignKey: 'createdBy' });
  UserProfile.hasMany(FinancialTransaction, { as: 'transactionsVoided', foreignKey: 'voidedBy' });
  FinancialTransaction.belongsTo(UserProfile, { as: 'creator', foreignKey: 'createdBy' });
  FinancialTransaction.belongsTo(UserProfile, { as: 'voider', foreignKey: 'voidedBy' });
  Category.hasMany(FinancialTransaction, { as: 'transactions', foreignKey: 'categoryId' });
  FinancialTransaction.belongsTo(Category, { as: 'category', foreignKey: 'categoryId' });
  Event.hasMany(FinancialTransaction, { as: 'transactions', foreignKey: 'eventId' });
  FinancialTransaction.belongsTo(Event, { as: 'event', foreignKey: 'eventId' });

  UserProfile.hasMany(AuditLog, { as: 'auditEntries', foreignKey: 'actorId' });
  AuditLog.belongsTo(UserProfile, { as: 'actor', foreignKey: 'actorId' });

  return Object.freeze({ UserProfile, Category, Event, FinancialTransaction, AuditLog });
}

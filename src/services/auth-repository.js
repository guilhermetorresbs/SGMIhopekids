const BOOTSTRAP_LOCK_NAMESPACE = 71_350;
const BOOTSTRAP_LOCK_KEY = 1;

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLocaleLowerCase('en-US') : '';
}

export function createAuthRepository({ sequelize, UserProfile, AuditLog, now = () => new Date() }) {
  if (!sequelize || !UserProfile || !AuditLog) throw new TypeError('Persistência de autenticação incompleta.');

  return Object.freeze({
    findById(id) {
      return UserProfile.findByPk(id);
    },

    async ensureProfileAndBootstrap(user, initialAdminEmail) {
      const email = normalizeEmail(user.email);
      const fullName = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? '').trim().slice(0, 120) || 'Membro Hope Kids';
      return sequelize.transaction(async (transaction) => {
        let profile = await UserProfile.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!profile) {
          profile = await UserProfile.create({
            id: user.id,
            fullName,
            email,
            role: 'viewer',
            status: 'pending',
          }, { transaction });
        }

        if (!user.email_confirmed_at && !user.confirmed_at) return profile;
        if (!email || email !== normalizeEmail(initialAdminEmail)) return profile;

        let admin = await UserProfile.findOne({ where: { role: 'admin' }, attributes: ['id'], transaction });
        if (admin) return profile;

        await sequelize.query('SELECT pg_advisory_xact_lock(:namespace, :lockKey)', {
          replacements: { namespace: BOOTSTRAP_LOCK_NAMESPACE, lockKey: BOOTSTRAP_LOCK_KEY },
          transaction,
        });
        admin = await UserProfile.findOne({ where: { role: 'admin' }, attributes: ['id'], transaction });
        if (admin) return profile;

        const approvedAt = now();
        await profile.update({ role: 'admin', status: 'active', approvedBy: null, approvedAt }, { transaction });
        await AuditLog.create({
          actorId: profile.id,
          action: 'admin_bootstrap',
          entityType: 'user_profile',
          entityId: profile.id,
          changes: { role: 'admin', status: 'active', source: 'initial_admin_bootstrap' },
          createdAt: approvedAt,
        }, { transaction });
        return profile;
      });
    },

    findPending() {
      return UserProfile.findAll({
        where: { status: 'pending' },
        attributes: ['id', 'fullName', 'email', 'role', 'status', 'createdAt'],
        order: [['createdAt', 'ASC']],
      });
    },

    async approvePending({ actorId, targetId, role }) {
      if (!['treasurer', 'viewer'].includes(role)) return { status: 'invalid_role' };
      return sequelize.transaction(async (transaction) => {
        const actor = await UserProfile.findOne({
          where: { id: actorId, role: 'admin', status: 'active' },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!actor) return { status: 'forbidden' };
        const target = await UserProfile.findByPk(targetId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!target || target.status !== 'pending') return { status: 'not_pending' };
        const approvedAt = now();
        await target.update({ role, status: 'active', approvedBy: actorId, approvedAt }, { transaction });
        await AuditLog.create({
          actorId,
          action: 'user_approved',
          entityType: 'user_profile',
          entityId: targetId,
          changes: { role, status: 'active' },
          createdAt: approvedAt,
        }, { transaction });
        return { status: 'approved', profile: target };
      });
    },
  });
}

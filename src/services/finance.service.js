import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { parseCents } from './money.js';

const DIRECTIONS = new Set(['income', 'expense']);
const EVENT_STATUSES = new Set(['planned', 'active', 'completed', 'cancelled']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class FinanceError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'FinanceError';
    this.status = status;
  }
}

function text(value, field, max, { optional = false } = {}) {
  const result = String(value ?? '').trim();
  if (!result && optional) return null;
  if (!result || result.length > max) throw new FinanceError(400, `${field} é obrigatório e deve ter até ${max} caracteres.`);
  return result;
}

function date(value, field, { optional = false } = {}) {
  const result = String(value ?? '').trim();
  if (!result && optional) return null;
  if (!DATE_RE.test(result) || Number.isNaN(Date.parse(`${result}T00:00:00Z`)) || new Date(`${result}T00:00:00Z`).toISOString().slice(0, 10) !== result) {
    throw new FinanceError(400, `Informe uma data válida para ${field}.`);
  }
  return result;
}

function direction(value) {
  if (!DIRECTIONS.has(value)) throw new FinanceError(400, 'Selecione entrada ou saída.');
  return value;
}

function uuidOrNull(value, field) {
  const id = String(value ?? '').trim();
  if (!id) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new FinanceError(400, `Identificador inválido: ${field}.`);
  }
  return id;
}

function publicError(error) {
  if (error instanceof FinanceError) throw error;
  if (error?.name === 'SequelizeUniqueConstraintError') throw new FinanceError(409, 'Já existe uma categoria com esse nome e tipo.');
  if (error?.name === 'SequelizeForeignKeyConstraintError') throw new FinanceError(409, 'O registro relacionado não está disponível.');
  if (error?.name === 'SequelizeValidationError') throw new FinanceError(400, 'Confira os campos e tente novamente.');
  throw error;
}

function changed(before, after, keys) {
  const result = {};
  for (const key of keys) {
    if (String(before[key] ?? '') !== String(after[key] ?? '')) result[key] = { from: before[key] ?? null, to: after[key] ?? null };
  }
  return result;
}

export function createFinanceService({ models, sequelize }) {
  const { Category, Event, FinancialTransaction, AuditLog } = models;

  async function audit(transaction, action, entityType, entityId, changes = null) {
    await AuditLog.create({
      id: randomUUID(), actorId: null, action, entityType, entityId, changes,
    }, { transaction });
  }

  async function transaction(work) {
    if (!sequelize) throw new FinanceError(503, 'A persistência ainda não está disponível.');
    return sequelize.transaction(work);
  }

  async function getCategory(id, options = {}) {
    const category = await Category.findByPk(id, options);
    if (!category) throw new FinanceError(404, 'Categoria não encontrada.');
    return category;
  }

  async function getEvent(id, options = {}) {
    const event = await Event.findByPk(id, options);
    if (!event) throw new FinanceError(404, 'Evento não encontrado.');
    return event;
  }

  async function getTransaction(id, options = {}) {
    const item = await FinancialTransaction.findByPk(id, options);
    if (!item) throw new FinanceError(404, 'Movimentação não encontrada.');
    return item;
  }

  async function ensureCategory(categoryId, movementDirection, options = {}) {
    const category = await getCategory(categoryId, options);
    if (!category.isActive) throw new FinanceError(409, 'A categoria está inativa.');
    if (category.direction !== movementDirection) throw new FinanceError(400, 'O tipo da categoria não corresponde à movimentação.');
    return category;
  }

  async function listCategories({ includeInactive = true } = {}) {
    return Category.findAll({ where: includeInactive ? {} : { isActive: true }, order: [['direction', 'ASC'], ['name', 'ASC']] });
  }

  async function saveCategory(id, input) {
    const values = {
      name: text(input.name, 'Nome', 80),
      direction: direction(input.direction),
      color: text(input.color, 'Cor', 20, { optional: true }),
    };
    if (values.color && !/^#[0-9a-f]{3}(?:[0-9a-f]{3}|[0-9a-f]{5})?$/i.test(values.color)) throw new FinanceError(400, 'A cor deve estar no formato hexadecimal, como #2e9c8c.');
    try {
      return await transaction(async (tx) => {
        if (!id) {
          const category = await Category.create({ ...values, createdBy: null }, { transaction: tx });
          await audit(tx, 'created', 'category', category.id, { name: values.name, direction: values.direction });
          return category;
        }
        const category = await getCategory(id, { transaction: tx, lock: tx.LOCK.UPDATE });
        const before = category.get({ plain: true });
        await category.update(values, { transaction: tx });
        await audit(tx, 'updated', 'category', category.id, changed(before, values, Object.keys(values)));
        return category;
      });
    } catch (error) { return publicError(error); }
  }

  async function setCategoryActive(id, isActive) {
    return transaction(async (tx) => {
      const category = await getCategory(id, { transaction: tx, lock: tx.LOCK.UPDATE });
      if (!isActive && await FinancialTransaction.count({ where: { categoryId: id, status: { [Op.ne]: 'voided' } }, transaction: tx })) {
        throw new FinanceError(409, 'Esta categoria já possui movimentações; ela será apenas inativada.');
      }
      await category.update({ isActive }, { transaction: tx });
      await audit(tx, isActive ? 'activated' : 'deactivated', 'category', category.id, { isActive });
      return category;
    });
  }

  async function listEvents() {
    return Event.findAll({ order: [['startsOn', 'DESC'], ['name', 'ASC']] });
  }

  async function saveEvent(id, input) {
    const startsOn = date(input.startsOn, 'início');
    const endsOn = date(input.endsOn, 'fim', { optional: true });
    if (endsOn && endsOn < startsOn) throw new FinanceError(400, 'A data final não pode ser anterior à inicial.');
    const status = input.status || 'planned';
    if (!EVENT_STATUSES.has(status)) throw new FinanceError(400, 'Estado de evento inválido.');
    let budgetCents;
    try { budgetCents = parseCents(input.budget, { allowZero: true }); } catch (error) { throw new FinanceError(400, error.message); }
    const values = {
      name: text(input.name, 'Nome', 120),
      description: text(input.description, 'Descrição', 5000, { optional: true }),
      startsOn, endsOn, budgetCents, status,
    };
    try {
      return await transaction(async (tx) => {
        if (!id) {
          const event = await Event.create({ ...values, createdBy: null }, { transaction: tx });
          await audit(tx, 'created', 'event', event.id, { name: values.name, startsOn, budgetCents });
          return event;
        }
        const event = await getEvent(id, { transaction: tx, lock: tx.LOCK.UPDATE });
        const before = event.get({ plain: true });
        await event.update(values, { transaction: tx });
        await audit(tx, 'updated', 'event', event.id, changed(before, values, Object.keys(values)));
        return event;
      });
    } catch (error) { return publicError(error); }
  }

  async function setEventStatus(id, status) {
    if (!EVENT_STATUSES.has(status)) throw new FinanceError(400, 'Estado de evento inválido.');
    return transaction(async (tx) => {
      const event = await getEvent(id, { transaction: tx, lock: tx.LOCK.UPDATE });
      const before = event.status;
      await event.update({ status }, { transaction: tx });
      await audit(tx, 'status_changed', 'event', event.id, { from: before, to: status });
      return event;
    });
  }

  async function transactionList({ from, to, direction: movementDirection, categoryId, eventId, query } = {}) {
    const where = {};
    if (from) where.transactionDate = { [Op.gte]: date(from, 'data inicial') };
    if (to) where.transactionDate = { ...(where.transactionDate ?? {}), [Op.lte]: date(to, 'data final') };
    if (from && to && from > to) throw new FinanceError(400, 'O início do período deve ser anterior ao fim.');
    if (movementDirection) where.direction = direction(movementDirection);
    if (categoryId) where.categoryId = uuidOrNull(categoryId, 'categoria');
    if (eventId) where.eventId = uuidOrNull(eventId, 'evento');
    if (query?.trim()) where.description = { [Op.iLike]: `%${query.trim().slice(0, 80)}%` };
    return FinancialTransaction.findAll({
      where,
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'direction'] }, { model: Event, as: 'event', attributes: ['id', 'name'] }],
      order: [['transactionDate', 'DESC'], ['createdAt', 'DESC']], limit: 500,
    });
  }

  async function saveTransaction(id, input) {
    const movementDirection = direction(input.direction);
    let amountCents;
    try { amountCents = parseCents(input.amount); } catch (error) { throw new FinanceError(400, error.message); }
    const values = {
      direction: movementDirection,
      transactionDate: date(input.transactionDate, 'movimentação'),
      amountCents,
      description: text(input.description, 'Descrição', 240),
      categoryId: uuidOrNull(input.categoryId, 'categoria'),
      eventId: uuidOrNull(input.eventId, 'evento'),
      status: input.status === 'pending' ? 'pending' : 'confirmed',
    };
    if (!values.categoryId) throw new FinanceError(400, 'Selecione uma categoria.');
    try {
      return await transaction(async (tx) => {
        await ensureCategory(values.categoryId, values.direction, { transaction: tx, lock: tx.LOCK.SHARE });
        if (values.eventId) {
          const event = await getEvent(values.eventId, { transaction: tx });
          if (event.status === 'cancelled') throw new FinanceError(409, 'Não é possível lançar movimentação em evento cancelado.');
        }
        if (!id) {
          const item = await FinancialTransaction.create({ ...values, createdBy: null, receiptKey: null }, { transaction: tx });
          await audit(tx, 'created', 'financial_transaction', item.id, { direction: values.direction, amountCents, transactionDate: values.transactionDate });
          return item;
        }
        const item = await getTransaction(id, { transaction: tx, lock: tx.LOCK.UPDATE });
        if (item.status === 'voided') throw new FinanceError(409, 'Movimentação estornada não pode ser editada.');
        const before = item.get({ plain: true });
        await item.update(values, { transaction: tx });
        await audit(tx, 'updated', 'financial_transaction', item.id, changed(before, values, Object.keys(values)));
        return item;
      });
    } catch (error) { return publicError(error); }
  }

  async function voidTransaction(id, reason) {
    const voidReason = text(reason, 'Motivo do estorno', 240);
    return transaction(async (tx) => {
      const item = await getTransaction(id, { transaction: tx, lock: tx.LOCK.UPDATE });
      if (item.status === 'voided') throw new FinanceError(409, 'Esta movimentação já foi estornada.');
      await item.update({ status: 'voided', voidedBy: null, voidedAt: new Date(), voidReason }, { transaction: tx });
      await audit(tx, 'voided', 'financial_transaction', item.id, { reason: voidReason });
      return item;
    });
  }

  async function getReport({ from, to } = {}) {
    const where = { status: 'confirmed' };
    if (from) where.transactionDate = { [Op.gte]: date(from, 'data inicial') };
    if (to) where.transactionDate = { ...(where.transactionDate ?? {}), [Op.lte]: date(to, 'data final') };
    if (from && to && from > to) throw new FinanceError(400, 'O início do período deve ser anterior ao fim.');
    const rows = await FinancialTransaction.findAll({
      where,
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'direction'] }, { model: Event, as: 'event', attributes: ['id', 'name'] }],
      order: [['transactionDate', 'DESC']], limit: 5000,
    });
    const summary = { income: 0n, expense: 0n };
    const categoryMap = new Map();
    const eventMap = new Map();
    for (const row of rows) {
      const amount = BigInt(String(row.amountCents));
      summary[row.direction] += amount;
      const cKey = `${row.categoryId}:${row.direction}`;
      const currentCategory = categoryMap.get(cKey) ?? { name: row.category?.name ?? 'Sem categoria', direction: row.direction, amountCents: 0n };
      currentCategory.amountCents += amount;
      categoryMap.set(cKey, currentCategory);
      if (row.eventId) {
        const currentEvent = eventMap.get(row.eventId) ?? { id: row.eventId, name: row.event?.name ?? 'Evento', incomeCents: 0n, expenseCents: 0n };
        currentEvent[`${row.direction}Cents`] += amount;
        eventMap.set(row.eventId, currentEvent);
      }
    }
    return {
      from: from || '', to: to || '',
      incomeCents: summary.income.toString(), expenseCents: summary.expense.toString(),
      balanceCents: (summary.income - summary.expense).toString(),
      categories: [...categoryMap.values()].map((item) => ({ ...item, amountCents: item.amountCents.toString() })),
      events: [...eventMap.values()].map((item) => ({ ...item, balanceCents: (item.incomeCents - item.expenseCents).toString(), incomeCents: item.incomeCents.toString(), expenseCents: item.expenseCents.toString() })),
      rows: rows.map((row) => row.get({ plain: true })),
    };
  }

  async function dashboard({ from, to } = {}) {
    const report = await getReport({ from, to });
    const [recent, categories, events] = await Promise.all([
      transactionList({ from, to }), listCategories({ includeInactive: false }), listEvents(),
    ]);
    return { ...report, recent: recent.slice(0, 8), categoryCount: categories.length, eventCount: events.length };
  }

  return Object.freeze({
    listCategories, saveCategory, setCategoryActive,
    listEvents, saveEvent, setEventStatus,
    transactionList, saveTransaction, voidTransaction,
    getReport, dashboard,
  });
}

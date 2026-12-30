import { formatCents, centsInput } from '../services/money.js';

const DIRECTION_LABELS = { income: 'Entrada', expense: 'Saída' };
const STATUS_LABELS = { pending: 'Pendente', confirmed: 'Confirmada', voided: 'Estornada' };

function databaseUnavailable(res) {
  res.set('Cache-Control', 'private, no-store, max-age=0');
  return res.status(503).render('pages/error', {
    title: 'Banco indisponível',
    message: 'Não foi possível conectar ao banco financeiro. Verifique a configuração do servidor antes de registrar dados.',
  });
}

function withService(service, res) {
  return service ? true : databaseUnavailable(res);
}

function currencyRows(report) {
  return {
    ...report,
    income: formatCents(report.incomeCents),
    expense: formatCents(report.expenseCents),
    balance: formatCents(report.balanceCents),
    categories: report.categories.map((row) => ({ ...row, directionLabel: DIRECTION_LABELS[row.direction], amount: formatCents(row.amountCents) })),
    events: report.events.map((row) => ({ ...row, income: formatCents(row.incomeCents), expense: formatCents(row.expenseCents), balance: formatCents(row.balanceCents) })),
  };
}

function decorateTransactions(rows) {
  return rows.map((row) => {
    const item = row.get ? row.get({ plain: true }) : row;
    return { ...item, amount: formatCents(item.amountCents), directionLabel: DIRECTION_LABELS[item.direction], statusLabel: STATUS_LABELS[item.status], canEdit: item.status !== 'voided' };
  });
}

function page(res, view, title, extra = {}) {
  res.set('Cache-Control', 'private, no-store, max-age=0');
  return res.render(view, { layout: 'app', title, pageTitle: title, ...extra });
}

export function createFinanceController(service) {
  const home = async (req, res, next) => {
    try {
      if (!service) {
        return page(res, 'pages/home', 'Visão geral', {
          databaseConfigured: false, databaseUnavailable: true, isDashboard: true,
        });
      }
      const report = currencyRows(await service.dashboard({ from: req.query.from, to: req.query.to }));
      return page(res, 'pages/home', 'Visão geral', {
        databaseConfigured: true, isDashboard: true, ...report,
        recent: decorateTransactions(report.recent ?? []),
        isEmpty: report.rows.length === 0,
      });
    } catch (error) { return next(error); }
  };

  const categories = async (_req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const records = await service.listCategories();
      return page(res, 'pages/categories', 'Categorias', {
        isCategories: true,
        categories: records.map((row) => ({ ...row.get({ plain: true }), directionLabel: DIRECTION_LABELS[row.direction], activeLabel: row.isActive ? 'Ativa' : 'Inativa' })),
        notice: _req.query.saved === '1' ? 'Categoria salva.' : '',
      });
    } catch (error) { return next(error); }
  };

  const categoryForm = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const category = req.params.id ? (await service.listCategories()).find((item) => item.id === req.params.id) : null;
      if (req.params.id && !category) return res.status(404).render('pages/error', { title: 'Não encontrado', message: 'Categoria não encontrada.' });
      const record = category?.get({ plain: true }) ?? { name: '', direction: 'income', color: '' };
      record.isIncome = record.direction === 'income';
      record.isExpense = record.direction === 'expense';
      return page(res, 'pages/category-form', category ? 'Editar categoria' : 'Nova categoria', { isCategories: true, category: record, isEditing: Boolean(category) });
    } catch (error) { return next(error); }
  };

  const saveCategory = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      await service.saveCategory(req.params.id || null, req.body);
      return res.redirect(303, '/categorias?saved=1');
    } catch (error) { return next(error); }
  };

  const toggleCategory = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const active = req.body.active === 'true';
      await service.setCategoryActive(req.params.id, active);
      return res.redirect(303, '/categorias?saved=1');
    } catch (error) { return next(error); }
  };

  const events = async (_req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const records = await service.listEvents();
      const report = await service.getReport();
      const withTotals = records.map((row) => {
        const totals = report.events.find((item) => item.id === row.id);
        const record = row.get({ plain: true });
        return { ...record, budget: formatCents(row.budgetCents), realizedIncome: formatCents(totals?.incomeCents ?? '0'), realizedExpense: formatCents(totals?.expenseCents ?? '0'), statusLabel: ({ planned: 'Planejado', active: 'Ativo', completed: 'Concluído', cancelled: 'Cancelado' })[record.status] };
      });
      return page(res, 'pages/events', 'Eventos e projetos', { isEvents: true, events: withTotals, notice: _req.query.saved === '1' ? 'Evento salvo.' : '' });
    } catch (error) { return next(error); }
  };

  const eventForm = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const event = req.params.id ? (await service.listEvents()).find((item) => item.id === req.params.id) : null;
      if (req.params.id && !event) return res.status(404).render('pages/error', { title: 'Não encontrado', message: 'Evento não encontrado.' });
      const record = event?.get({ plain: true }) ?? { name: '', description: '', startsOn: '', endsOn: '', budgetCents: '0', status: 'planned' };
      record.isPlanned = record.status === 'planned';
      record.isActive = record.status === 'active';
      record.isCompleted = record.status === 'completed';
      record.isCancelled = record.status === 'cancelled';
      return page(res, 'pages/event-form', event ? 'Editar evento' : 'Novo evento', { isEvents: true, event: { ...record, budget: centsInput(record.budgetCents) }, isEditing: Boolean(event) });
    } catch (error) { return next(error); }
  };

  const saveEvent = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      await service.saveEvent(req.params.id || null, req.body);
      return res.redirect(303, '/eventos?saved=1');
    } catch (error) { return next(error); }
  };

  const changeEventStatus = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      await service.setEventStatus(req.params.id, req.body.status);
      return res.redirect(303, '/eventos?saved=1');
    } catch (error) { return next(error); }
  };

  const transactions = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const filter = { from: req.query.from || undefined, to: req.query.to || undefined, direction: req.query.direction || undefined, categoryId: req.query.categoryId || undefined, eventId: req.query.eventId || undefined, query: req.query.q || undefined };
      const [rows, categories, events] = await Promise.all([service.transactionList(filter), service.listCategories(), service.listEvents()]);
      return page(res, 'pages/transactions', 'Movimentações', {
        isTransactions: true, transactions: decorateTransactions(rows), directionIncome: filter.direction === 'income', directionExpense: filter.direction === 'expense',
        categories: categories.map((item) => ({ ...item.get({ plain: true }), selected: item.id === filter.categoryId })), events: events.map((item) => ({ ...item.get({ plain: true }), selected: item.id === filter.eventId })),
        filter: req.query, hasTransactions: rows.length > 0,
      });
    } catch (error) { return next(error); }
  };

  const transactionForm = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const [categories, events] = await Promise.all([service.listCategories({ includeInactive: false }), service.listEvents()]);
      const item = req.params.id ? (await service.transactionList()).find((row) => row.id === req.params.id) : null;
      if (req.params.id && !item) return res.status(404).render('pages/error', { title: 'Não encontrado', message: 'Movimentação não encontrada.' });
      if (item?.status === 'voided') return res.status(409).render('pages/error', { title: 'Movimentação estornada', message: 'Um lançamento estornado não pode ser editado.' });
      const value = item?.get({ plain: true }) ?? { direction: req.query.direction === 'expense' ? 'expense' : 'income', transactionDate: new Date().toISOString().slice(0, 10), amountCents: '0', description: '', categoryId: '', eventId: '', status: 'confirmed' };
      value.isIncome = value.direction === 'income';
      value.isExpense = value.direction === 'expense';
      value.isPending = value.status === 'pending';
      value.isConfirmed = value.status === 'confirmed';
      return page(res, 'pages/transaction-form', item ? 'Editar movimentação' : 'Nova movimentação', {
        isTransactions: true, isEditing: Boolean(item), transaction: { ...value, amount: centsInput(value.amountCents) },
        categories: categories.map((row) => ({ ...row.get({ plain: true }), selected: row.id === value.categoryId })),
        events: events.filter((row) => row.status !== 'cancelled').map((row) => ({ ...row.get({ plain: true }), selected: row.id === value.eventId })),
      });
    } catch (error) { return next(error); }
  };

  const saveTransaction = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      await service.saveTransaction(req.params.id || null, req.body);
      return res.redirect(303, '/movimentacoes?saved=1');
    } catch (error) { return next(error); }
  };

  const voidTransaction = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      await service.voidTransaction(req.params.id, req.body.reason);
      return res.redirect(303, '/movimentacoes?saved=1');
    } catch (error) { return next(error); }
  };

  const reports = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const report = currencyRows(await service.getReport({ from: req.query.from || undefined, to: req.query.to || undefined }));
      return page(res, 'pages/reports', 'Relatórios', { isReports: true, ...report });
    } catch (error) { return next(error); }
  };

  const reportCsv = async (req, res, next) => {
    try {
      if (!withService(service, res)) return;
      const report = await service.getReport({ from: req.query.from || undefined, to: req.query.to || undefined });
      const cell = (value) => {
        const raw = String(value ?? '');
        const safe = /^[\s]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
        return `"${safe.replaceAll('"', '""')}"`;
      };
      const lines = [
        ['Data', 'Tipo', 'Descrição', 'Categoria', 'Evento', 'Valor (R$)', 'Estado'].map(cell).join(';'),
        ...report.rows.map((row) => [row.transactionDate, DIRECTION_LABELS[row.direction], row.description, row.category?.name, row.event?.name, centsInput(row.amountCents).replace('.', ','), STATUS_LABELS[row.status]].map(cell).join(';')),
      ];
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="hope-kids-relatorio.csv"', 'Cache-Control': 'private, no-store' });
      return res.send(`\uFEFF${lines.join('\r\n')}`);
    } catch (error) { return next(error); }
  };

  return Object.freeze({ home, categories, categoryForm, saveCategory, toggleCategory, events, eventForm, saveEvent, changeEventStatus, transactions, transactionForm, saveTransaction, voidTransaction, reports, reportCsv });
}

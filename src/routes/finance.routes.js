import { Router } from 'express';
import { createFinanceController } from '../controllers/finance.controller.js';
import { csrfProtection } from '../middleware/csrf.js';

export function createFinanceRouter({ service, config }) {
  const router = Router();
  const controller = createFinanceController(service);
  const csrf = csrfProtection(config);

  router.get('/', controller.home);
  router.get('/app', controller.home);

  router.get('/categorias', controller.categories);
  router.get('/categorias/nova', controller.categoryForm);
  router.get('/categorias/:id/editar', controller.categoryForm);
  router.post('/categorias', csrf, controller.saveCategory);
  router.post('/categorias/:id', csrf, controller.saveCategory);
  router.post('/categorias/:id/estado', csrf, controller.toggleCategory);

  router.get('/eventos', controller.events);
  router.get('/eventos/novo', controller.eventForm);
  router.get('/eventos/:id/editar', controller.eventForm);
  router.post('/eventos', csrf, controller.saveEvent);
  router.post('/eventos/:id', csrf, controller.saveEvent);
  router.post('/eventos/:id/estado', csrf, controller.changeEventStatus);

  router.get('/movimentacoes', controller.transactions);
  router.get('/movimentacoes/nova', controller.transactionForm);
  router.get('/movimentacoes/:id/editar', controller.transactionForm);
  router.post('/movimentacoes', csrf, controller.saveTransaction);
  router.post('/movimentacoes/:id', csrf, controller.saveTransaction);
  router.post('/movimentacoes/:id/estornar', csrf, controller.voidTransaction);

  router.get('/relatorios', controller.reports);
  router.get('/relatorios.csv', controller.reportCsv);
  return router;
}

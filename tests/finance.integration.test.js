import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { DataTypes, Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';
import { createApp } from '../src/app.js';
import { initializeModels } from '../src/models/index.js';
import { createFinanceService } from '../src/services/finance.service.js';

const databaseUrl = process.env.SGMI_TEST_DATABASE_URL;
const projectRoot = path.resolve(import.meta.dirname, '..');
const config = { port: 3000, nodeEnv: 'test', databaseUrl: null, databaseCaCert: null, supabaseUrl: null, supabaseAnonKey: null, appPublicOrigin: null };

test('PostgreSQL isolado: migrations, CRUD financeiro, auditoria, CSRF e relatórios', { skip: !databaseUrl }, async (t) => {
  const parsed = new URL(databaseUrl);
  assert.ok(['localhost', '127.0.0.1', '::1'].includes(parsed.hostname), 'SGMI_TEST_DATABASE_URL deve apontar somente para loopback local.');
  const sequelize = new Sequelize(databaseUrl, { dialect: 'postgres', logging: false, dialectOptions: { ssl: false } });
  let server;
  try {
    await sequelize.authenticate();
    const migrationRunner = new Umzug({
      migrations: {
        glob: path.join(projectRoot, 'migrations/*.js'),
        resolve: ({ name, path: migrationPath, context }) => ({
          name,
          up: async () => {
            const migration = await import(pathToFileURL(migrationPath).href);
            return migration.up({ queryInterface: context, DataTypes, Sequelize });
          },
          down: async () => {
            const migration = await import(pathToFileURL(migrationPath).href);
            return migration.down({ queryInterface: context, DataTypes, Sequelize });
          },
        }),
      },
      context: sequelize.getQueryInterface(),
      storage: new SequelizeStorage({ sequelize }),
      logger: undefined,
    });
    await migrationRunner.up();

    const models = initializeModels(sequelize);
    const service = createFinanceService({ models, sequelize });
    const app = createApp({ config, sequelize, models });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const pagePaths = ['/app', '/categorias', '/categorias/nova', '/eventos', '/eventos/novo', '/movimentacoes', '/movimentacoes/nova', '/relatorios'];
    for (const route of pagePaths) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 200, `${route} deve renderizar`);
      assert.match(response.headers.get('cache-control'), /no-store/);
      const html = await response.text();
      assert.match(html, /<!doctype html>/i, `${route} deve incluir documento HTML completo`);
      assert.match(html, /href="\/css\/finance\.css"/, `${route} deve referenciar o CSS financeiro`);
    }
    const stylesheet = await fetch(`${baseUrl}/css/finance.css`);
    assert.equal(stylesheet.status, 200);
    assert.match(stylesheet.headers.get('content-type'), /text\/css/);

    const formResponse = await fetch(`${baseUrl}/categorias/nova`);
    const cookie = formResponse.headers.getSetCookie().find((value) => value.startsWith('hope_kids_csrf='));
    const csrfToken = (await formResponse.text()).match(/name="_csrf" value="([^"]+)"/)?.[1];
    assert.ok(cookie);
    assert.ok(csrfToken);
    const cookiePair = cookie.split(';', 1)[0];
    const post = (route, values) => fetch(`${baseUrl}${route}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        cookie: cookiePair,
        origin: baseUrl,
        referer: `${baseUrl}${route}`,
      },
      body: new URLSearchParams({ _csrf: csrfToken, ...values }),
      redirect: 'manual',
    });

    const categoryPost = await post('/categorias', { name: 'Contribuições teste', direction: 'income', color: '#2e9c8c' });
    assert.equal(categoryPost.status, 303);
    const category = (await service.listCategories()).find((item) => item.name === 'Contribuições teste');
    assert.ok(category);
    assert.equal(category.createdBy, null);

    const expenseCategory = await service.saveCategory(null, { name: 'Materiais teste', direction: 'expense', color: '#d96f5d' });
    const event = await service.saveEvent(null, { name: 'Encontro teste', description: 'Teste isolado', startsOn: '2026-01-01', endsOn: '2026-12-31', budget: '1200.00', status: 'planned' });
    assert.equal(event.createdBy, null);

    const incoming = await service.saveTransaction(null, {
      direction: 'income', transactionDate: '2026-05-04', amount: '125.35', description: 'Oferta teste', categoryId: category.id, eventId: event.id, status: 'confirmed',
    });
    await service.saveTransaction(null, {
      direction: 'expense', transactionDate: '2026-05-05', amount: '25.10', description: 'Material teste', categoryId: expenseCategory.id, eventId: event.id, status: 'confirmed',
    });
    assert.equal(incoming.amountCents, '12535');
    assert.equal(incoming.createdBy, null);

    const report = await service.getReport({ from: '2026-05-01', to: '2026-05-31' });
    assert.equal(report.incomeCents, '12535');
    assert.equal(report.expenseCents, '2510');
    assert.equal(report.balanceCents, '10025');
    assert.equal(report.events[0].id, event.id);

    const duplicateDirection = await service.saveTransaction(null, {
      direction: 'income', transactionDate: '2026-05-06', amount: '1.00', description: 'Inválida teste', categoryId: expenseCategory.id, status: 'confirmed',
    }).then(() => null, (error) => error);
    assert.equal(duplicateDirection.status, 400);

    const categoryEdit = await service.saveCategory(category.id, { name: 'Ofertas teste', direction: 'income', color: '#abcdef' });
    assert.equal(categoryEdit.name, 'Ofertas teste');
    const categoryCannotDisable = await service.setCategoryActive(category.id, false).then(() => null, (error) => error);
    assert.equal(categoryCannotDisable.status, 409);

    const transactionEdit = await service.saveTransaction(incoming.id, {
      direction: 'income', transactionDate: '2026-05-04', amount: '130.00', description: 'Oferta atualizada', categoryId: category.id, eventId: event.id, status: 'confirmed',
    });
    assert.equal(transactionEdit.amountCents, '13000');
    const voided = await service.voidTransaction(incoming.id, 'Duplicidade simulada');
    assert.equal(voided.status, 'voided');
    assert.equal(voided.voidedBy, null);
    const cannotEditVoided = await service.saveTransaction(incoming.id, {
      direction: 'income', transactionDate: '2026-05-04', amount: '130.00', description: 'Não deve editar', categoryId: category.id, status: 'confirmed',
    }).then(() => null, (error) => error);
    assert.equal(cannotEditVoided.status, 409);

    await service.setEventStatus(event.id, 'cancelled');
    const cancelledEvent = await service.saveTransaction(null, {
      direction: 'income', transactionDate: '2026-05-07', amount: '1.00', description: 'Evento cancelado', categoryId: category.id, eventId: event.id, status: 'confirmed',
    }).then(() => null, (error) => error);
    assert.equal(cancelledEvent.status, 409);

    const auditRows = await models.AuditLog.findAll({ order: [['createdAt', 'ASC']] });
    assert.ok(auditRows.length >= 8);
    assert.ok(auditRows.every((row) => row.actorId === null));

    const csv = await fetch(`${baseUrl}/relatorios.csv?from=2026-05-01&to=2026-05-31`);
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(await csv.text(), /Material teste/);
    const transactionsHtml = await (await fetch(`${baseUrl}/movimentacoes`)).text();
    assert.match(transactionsHtml, /name="_csrf" value="[^"]+"/);
    assert.match(transactionsHtml, /Estornar/);
    const savedCategoryHtml = await (await fetch(`${baseUrl}/categorias`)).text();
    assert.match(savedCategoryHtml, /Ofertas teste/);

    const noDelete = await fetch(`${baseUrl}/movimentacoes/${incoming.id}`, { method: 'DELETE' });
    assert.equal(noDelete.status, 404);
  } finally {
    if (server?.listening) {
      server.close();
      await once(server, 'close');
    }
    await sequelize.close();
  }
});

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { engine } from 'express-handlebars';
import helmet from 'helmet';
import { readConfig } from './config/env.js';
import { createDatabase } from './config/database.js';
import { initializeModels } from './models/index.js';
import { createFinanceService } from './services/finance.service.js';
import { issueCsrfToken } from './middleware/csrf.js';
import { createFinanceRouter } from './routes/finance.routes.js';
import webRoutes from './routes/web.routes.js';
import { notFound } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDir, '..');

export function createApp(options = {}) {
  const config = options.config ?? readConfig();
  const app = express();
  const viewsDir = path.join(currentDir, 'views');
  const sequelize = options.sequelize ?? createDatabase(config);
  const models = options.models ?? (sequelize ? initializeModels(sequelize) : null);
  const financeService = models ? createFinanceService({ models, sequelize }) : null;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.engine('handlebars', engine({
    extname: '.handlebars',
    defaultLayout: 'main',
    layoutsDir: path.join(viewsDir, 'layouts'),
  }));
  app.set('view engine', 'handlebars');
  app.set('views', viewsDir);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'base-uri': ["'self'"],
        'font-src': ["'self'", 'data:'],
        'form-action': ["'self'"],
        'frame-ancestors': null,
        'img-src': ["'self'", 'data:'],
        'object-src': ["'none'"],
        'script-src': ["'self'"],
        'style-src': ["'self'"],
        'upgrade-insecure-requests': null,
      },
    },
    xFrameOptions: false,
  }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.join(projectRoot, 'public'), { maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method === 'GET' && req.path !== '/health' && req.accepts('html')) {
      res.locals.csrfToken = issueCsrfToken(req, res, config);
    }
    return next();
  });
  app.use(createFinanceRouter({ service: financeService, config }));
  app.use(webRoutes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

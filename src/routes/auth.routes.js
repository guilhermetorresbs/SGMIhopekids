import { Router } from 'express';
import { authRateLimit } from '../middleware/auth-rate-limit.js';
import { csrfProtection } from '../middleware/csrf.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { createAuthController } from '../controllers/auth.controller.js';

export function createAuthRoutes({ authService, config, supabaseClientFactory }) {
  const router = Router();
  const controller = createAuthController({ authService, config, supabaseClientFactory });
  const requireAuth = createAuthMiddleware({ authService, config, supabaseClientFactory });
  const csrf = csrfProtection(config);

  router.get('/login', controller.showLogin);
  router.post('/login', authRateLimit, csrf, controller.login);
  router.get('/cadastro', controller.showSignup);
  router.post('/cadastro', authRateLimit, csrf, controller.signup);
  router.get('/auth/callback', controller.callback);
  router.post('/logout', csrf, controller.logout);
  router.get('/acesso/pendente', controller.showPending);
  router.get('/acesso/suspenso', controller.showSuspended);
  router.get('/app', requireAuth, controller.showApp);
  router.get('/admin/usuarios', requireAuth, controller.listPending);
  router.post('/admin/usuarios/:id/aprovar', requireAuth, csrf, controller.approve);

  return router;
}

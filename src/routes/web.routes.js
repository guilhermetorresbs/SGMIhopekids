import { Router } from 'express';
import { showHome } from '../controllers/home.controller.js';
import { showHealth } from '../controllers/health.controller.js';

const router = Router();

router.get('/', showHome);
router.get('/app', showHome);
router.get(['/login', '/cadastro', '/acesso/pendente', '/acesso/suspenso'], (_req, res) => res.redirect(303, '/app'));
router.get('/health', showHealth);

export default router;

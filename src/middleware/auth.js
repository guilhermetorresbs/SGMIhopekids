import { getPublicOrigin } from '../config/supabase.js';

function logPreviewAccessStage(req, config, stage) {
  if (req.path !== '/app') return;
  const origin = getPublicOrigin(req, config);
  const hostname = origin ? new URL(origin).hostname : '';
  if (hostname.endsWith('.manus.computer') || hostname.endsWith('.manus.im')) {
    console.info('[auth.app.preview]', stage);
  }
}

export function createAuthMiddleware({ authService, config, supabaseClientFactory }) {
  return async (req, res, next) => {
    logPreviewAccessStage(req, config, 'guard-entered');
    res.set('Cache-Control', 'private, no-store, max-age=0');
    res.set('Pragma', 'no-cache');
    if (!authService || !config.supabaseUrl || !config.supabaseAnonKey || !config.databaseUrl) {
      return res.status(503).render('pages/error', {
        title: 'Acesso indisponível',
        message: 'O serviço de acesso ainda não está configurado. Tente novamente mais tarde.',
      });
    }
    try {
      logPreviewAccessStage(req, config, 'supabase-user-check-start');
      const supabase = supabaseClientFactory({ req, res, config });
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        logPreviewAccessStage(req, config, 'supabase-user-not-found');
        return res.redirect(303, '/login');
      }
      logPreviewAccessStage(req, config, 'supabase-user-found');
      if (!data.user.email_confirmed_at && !data.user.confirmed_at) {
        logPreviewAccessStage(req, config, 'email-unconfirmed');
        return res.redirect(303, '/login?erro=1');
      }
      logPreviewAccessStage(req, config, 'profile-lookup-start');
      const profile = await authService.getProfile(data.user.id);
      if (!profile) {
        logPreviewAccessStage(req, config, 'profile-missing');
        return res.redirect(303, '/acesso/pendente');
      }
      req.authUser = data.user;
      req.profile = profile;
      if (profile.status === 'pending') {
        logPreviewAccessStage(req, config, 'profile-pending');
        return res.redirect(303, '/acesso/pendente');
      }
      if (profile.status === 'suspended') {
        logPreviewAccessStage(req, config, 'profile-suspended');
        return res.redirect(303, '/acesso/suspenso');
      }
      if (req.path.startsWith('/admin/') && (profile.role !== 'admin' || profile.status !== 'active')) {
        return res.status(403).render('pages/error', { title: 'Ação não autorizada', message: 'Esta área está disponível somente para administradores ativos.' });
      }
      req.publicOrigin = getPublicOrigin(req, config);
      logPreviewAccessStage(req, config, 'access-granted');
      return next();
    } catch (error) {
      logPreviewAccessStage(req, config, error?.name === 'TypeError' ? 'guard-type-error' : 'guard-other-error');
      return res.status(503).render('pages/error', {
        title: 'Acesso temporariamente indisponível',
        message: 'Não foi possível validar sua sessão agora. Tente novamente mais tarde.',
      });
    }
  };
}

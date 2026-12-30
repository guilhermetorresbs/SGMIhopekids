import { getPublicOrigin } from '../config/supabase.js';
import { issueCsrfToken, clearCsrfCookie } from '../middleware/csrf.js';

const GENERIC_AUTH_MESSAGE = 'Se os dados forem válidos, você receberá orientações para continuar.';
const isConfirmed = (user) => Boolean(user?.email_confirmed_at || user?.confirmed_at);
const ROLE_LABELS = { admin: 'Administrador', treasurer: 'Tesoureiro', viewer: 'Visualizador' };

function renderAuthPage(req, res, config, page, { error = false, notice = null } = {}) {
  const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey && config.databaseUrl);
  return res.status(configured ? 200 : 200).render(`pages/${page}`, {
    title: page === 'login' ? 'Entrar · Hope Kids' : 'Criar acesso · Hope Kids',
    csrfToken: issueCsrfToken(req, res, config),
    error,
    notice,
    configured,
  });
}

function unavailable(res) {
  return res.status(503).render('pages/error', {
    title: 'Acesso temporariamente indisponível',
    message: 'O serviço de acesso ainda não está configurado. Tente novamente mais tarde.',
  });
}

function identityClient(req, res, config, factory) {
  return factory({ req, res, config });
}

function redirectByStatus(res, profile) {
  if (profile.status === 'active') return res.redirect(303, '/app');
  if (profile.status === 'suspended') return res.redirect(303, '/acesso/suspenso');
  return res.redirect(303, '/acesso/pendente');
}

export function createAuthController({ authService, config, supabaseClientFactory }) {
  const usable = () => Boolean(authService && config.supabaseUrl && config.supabaseAnonKey && config.databaseUrl);
  const logPreviewLoginStage = (req, stage) => {
    const publicOrigin = getPublicOrigin(req, config);
    const hostname = publicOrigin ? new URL(publicOrigin).hostname : '';
    if (hostname.endsWith('.manus.computer') || hostname.endsWith('.manus.im')) {
      console.info('[auth.login.preview]', stage);
    }
  };

  async function establishConfirmedProfile(user) {
    if (!isConfirmed(user)) return null;
    return authService.ensureProfile(user);
  }

  return {
    showLogin(req, res) { return renderAuthPage(req, res, config, 'login', { error: req.query.erro === '1' }); },
    showSignup(req, res) { return renderAuthPage(req, res, config, 'signup', { notice: req.query.enviado === '1' ? GENERIC_AUTH_MESSAGE : null }); },

    async signup(req, res) {
      if (!usable()) return unavailable(res);
      const fullName = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.senha === 'string' ? req.body.senha : '';
      if (fullName.length < 2 || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 128) {
        return res.status(400).render('pages/signup', {
          title: 'Criar acesso · Hope Kids', csrfToken: issueCsrfToken(req, res, config), error: true,
          configured: true, notice: 'Confira o nome, o e-mail e use uma senha com pelo menos 10 caracteres.',
        });
      }
      try {
        const supabase = identityClient(req, res, config, supabaseClientFactory);
        if (!supabase) return unavailable(res);
        const origin = getPublicOrigin(req, config);
        if (!origin) return unavailable(res);
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: `${origin}/auth/callback`,
          },
        });
        if (error) return res.redirect(303, '/cadastro?enviado=1');
        if (data.session) {
          const { data: verified, error: verificationError } = await supabase.auth.getUser();
          if (!verificationError && isConfirmed(verified.user)) {
            const profile = await establishConfirmedProfile(verified.user);
            if (profile) return redirectByStatus(res, profile);
          }
        }
        return res.redirect(303, '/cadastro?enviado=1');
      } catch {
        return res.redirect(303, '/cadastro?enviado=1');
      }
    },

    async callback(req, res) {
      if (!usable()) return unavailable(res);
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      if (!code) return res.redirect(303, '/login?erro=1');
      try {
        const supabase = identityClient(req, res, config, supabaseClientFactory);
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) return res.redirect(303, '/login?erro=1');
        const { data, error } = await supabase.auth.getUser();
        if (error || !isConfirmed(data.user)) return res.redirect(303, '/login?erro=1');
        const profile = await establishConfirmedProfile(data.user);
        return profile ? redirectByStatus(res, profile) : res.redirect(303, '/login?erro=1');
      } catch {
        return res.redirect(303, '/login?erro=1');
      }
    },

    async login(req, res) {
      logPreviewLoginStage(req, 'handler-entered');
      res.once('finish', () => {
        const header = res.getHeader('Set-Cookie');
        const cookies = Array.isArray(header) ? header : header ? [header] : [];
        const authCookieSet = cookies.some((cookie) => /^hope_kids_auth(?:\.\d+)?=/i.test(String(cookie)));
        const cookieHeaderBytes = cookies.reduce((total, cookie) => total + Buffer.byteLength(String(cookie)), 0);
        logPreviewLoginStage(req, `response-finished-${res.statusCode}-${authCookieSet ? 'auth-cookie-set' : 'no-auth-cookie'}-cookies-${cookies.length}-bytes-${cookieHeaderBytes}`);
      });
      res.once('close', () => {
        if (!res.writableFinished) logPreviewLoginStage(req, 'response-closed-before-finish');
      });
      if (!usable()) {
        logPreviewLoginStage(req, 'configuration-unavailable');
        return unavailable(res);
      }
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.senha === 'string' ? req.body.senha : '';
      if (!email || !password || password.length > 128) {
        logPreviewLoginStage(req, 'input-rejected');
        return res.redirect(303, '/login?erro=1');
      }
      let stage = 'client-create';
      try {
        const supabase = identityClient(req, res, config, supabaseClientFactory);
        if (!supabase) {
          logPreviewLoginStage(req, 'client-unavailable');
          return unavailable(res);
        }
        stage = 'supabase-signin';
        logPreviewLoginStage(req, 'supabase-signin-start');
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) {
          logPreviewLoginStage(req, 'supabase-signin-rejected');
          return res.redirect(303, '/login?erro=1');
        }
        logPreviewLoginStage(req, 'supabase-signin-accepted');
        stage = 'identity-validation';
        logPreviewLoginStage(req, 'identity-validation-start');
        const { data, error } = await supabase.auth.getUser();
        if (error || !isConfirmed(data.user)) {
          logPreviewLoginStage(req, 'identity-validation-rejected');
          return res.redirect(303, '/login?erro=1');
        }
        stage = 'profile-load';
        logPreviewLoginStage(req, 'profile-load-start');
        const profile = await establishConfirmedProfile(data.user);
        logPreviewLoginStage(req, profile ? 'profile-loaded' : 'profile-missing');
        return profile ? redirectByStatus(res, profile) : res.redirect(303, '/login?erro=1');
      } catch (error) {
        logPreviewLoginStage(req, `handler-failed-${stage}-${error?.name === 'TypeError' ? 'type-error' : 'other'}`);
        return res.redirect(303, '/login?erro=1');
      }
    },

    async logout(req, res) {
      const supabase = identityClient(req, res, config, supabaseClientFactory);
      if (supabase) {
        try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* cookies below are cleared regardless */ }
      }
      clearCsrfCookie(req, res, config);
      const secure = getPublicOrigin(req, config)?.startsWith('https://') ?? false;
      res.append('Set-Cookie', `hope_kids_auth=; Path=/; HttpOnly; Max-Age=0; SameSite=${secure ? 'None' : 'Lax'}${secure ? '; Secure' : ''}`);
      return res.redirect(303, '/login');
    },

    async showApp(req, res) {
      return res.render('pages/protected', {
        title: 'Área interna · Hope Kids',
        name: req.profile.fullName,
        role: ROLE_LABELS[req.profile.role] ?? 'Membro',
        isAdmin: req.profile.role === 'admin',
        csrfToken: issueCsrfToken(req, res, config),
      });
    },

    showPending(req, res) {
      res.set('Cache-Control', 'private, no-store, max-age=0');
      return res.status(200).render('pages/access-status', {
        title: 'Acesso aguardando aprovação', heading: 'Seu acesso está em análise',
        message: 'A equipe responsável precisa aprovar sua conta antes de liberar o conteúdo financeiro.',
        status: 'Pendente', csrfToken: issueCsrfToken(req, res, config),
      });
    },

    showSuspended(req, res) {
      res.set('Cache-Control', 'private, no-store, max-age=0');
      return res.status(200).render('pages/access-status', {
        title: 'Acesso suspenso', heading: 'Seu acesso está suspenso',
        message: 'Fale com um administrador da equipe para receber orientação.',
        status: 'Suspenso', csrfToken: issueCsrfToken(req, res, config),
      });
    },

    async listPending(req, res) {
      const profiles = await authService.listPending();
      return res.render('pages/admin-users', {
        title: 'Aprovações · Hope Kids', profiles,
        csrfToken: issueCsrfToken(req, res, config),
        name: req.profile.fullName,
      });
    },

    async approve(req, res) {
      const role = req.body.role;
      if (!['treasurer', 'viewer'].includes(role)) {
        return res.status(400).render('pages/error', {
          title: 'Perfil de acesso inválido',
          message: 'Escolha Tesoureiro ou Visualizador para aprovar este cadastro.',
        });
      }
      const result = await authService.approve({ actorId: req.profile.id, targetId: req.params.id, role });
      if (result.status === 'approved') return res.redirect(303, '/admin/usuarios?aprovado=1');
      if (result.status === 'forbidden') return res.status(403).render('pages/error', { title: 'Ação não autorizada', message: 'Sua permissão mudou. Entre novamente e tente outra vez.' });
      return res.status(409).redirect('/admin/usuarios?erro=1');
    },
  };
}

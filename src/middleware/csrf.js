import { randomBytes, timingSafeEqual } from 'node:crypto';
import { getPublicOrigin, parseCookies } from '../config/supabase.js';

const CSRF_COOKIE = 'hope_kids_csrf';

function appendCookie(res, cookie) {
  const current = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', current ? [...(Array.isArray(current) ? current : [current]), cookie] : cookie);
}

function cookieAttributes(req, config) {
  const secure = getPublicOrigin(req, config)?.startsWith('https://') ?? false;
  return `Path=/; SameSite=${secure ? 'None' : 'Lax'}${secure ? '; Secure' : ''}`;
}

export function issueCsrfToken(req, res, config) {
  // O Preview pode enviar Origin: null em contexto de origem opaca; permita
  // Referer somente na mesma origem para que a checagem continue verificável.
  res.set('Referrer-Policy', 'same-origin');
  const cookies = parseCookies(req.headers.cookie);
  let token = cookies[CSRF_COOKIE];
  if (!token || !/^[A-Za-z0-9_-]{32,}$/.test(token)) {
    token = randomBytes(32).toString('base64url');
    appendCookie(res, `${CSRF_COOKIE}=${token}; ${cookieAttributes(req, config)}; Max-Age=43200`);
  }
  return token;
}

function constantTimeMatch(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sameOrigin(req, config) {
  const expected = getPublicOrigin(req, config);
  const origin = req.get('origin');
  const supplied = origin && origin !== 'null' ? origin : req.get('referer');
  if (!expected || !supplied) return false;
  try { return new URL(supplied).origin === expected; } catch { return false; }
}

export function csrfProtection(config) {
  return (req, res, next) => {
    const suppliedCookie = parseCookies(req.headers.cookie)[CSRF_COOKIE];
    const token = req.body?._csrf;
    const originMatches = sameOrigin(req, config);
    const tokenMatches = constantTimeMatch(suppliedCookie, token);
    if (!originMatches || !tokenMatches) {
      const publicOrigin = getPublicOrigin(req, config);
      const hostname = publicOrigin ? new URL(publicOrigin).hostname : '';
      const isPreviewOrigin = hostname.endsWith('.manus.computer') || hostname.endsWith('.manus.im');
      if (isPreviewOrigin) {
        const reason = !originMatches
          ? 'origin-mismatch'
          : !suppliedCookie
            ? 'csrf-cookie-missing'
            : !token
              ? 'csrf-form-token-missing'
              : 'csrf-cookie-token-mismatch';
        res.set('X-Hope-Kids-CSRF-Diagnostic', reason);
      }
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[csrf] rejected', {
          originMatches,
          cookiePresent: Boolean(suppliedCookie),
          tokenPresent: typeof token === 'string' && token.length > 0,
          tokenMatches,
        });
      }
      return res.status(403).render('pages/error', {
        title: 'Sessão não validada',
        message: 'Não foi possível validar este envio. Atualize a página e tente novamente.',
      });
    }
    return next();
  };
}

export function clearCsrfCookie(req, res, config) {
  appendCookie(res, `${CSRF_COOKIE}=; ${cookieAttributes(req, config)}; Max-Age=0`);
}

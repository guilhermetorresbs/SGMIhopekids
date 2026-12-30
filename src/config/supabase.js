import { createServerClient } from '@supabase/ssr';
import { readConfig } from './env.js';

const SESSION_COOKIE_NAME = 'hope_kids_auth';
const PREVIEW_SUFFIXES = ['.manus.computer', '.manus.im'];

export function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const separator = part.indexOf('=');
    if (separator < 0) return null;
    const name = part.slice(0, separator).trim();
    if (!name) return null;
    const value = part.slice(separator + 1).trim();
    try { return [name, decodeURIComponent(value)]; } catch { return [name, value]; }
  }).filter(Boolean));
}

function parseConfiguredOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

function validHost(value, { previewOnly = false } = {}) {
  if (!value || value.includes(',') || value.includes('@') || /[\s/\\?#]/.test(value)) return false;
  let url;
  try { url = new URL(`https://${value}`); } catch { return false; }
  if (url.host !== value.toLowerCase() || url.username || url.password) return false;
  return !previewOnly || PREVIEW_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
}

/** Deriva a origem externa somente de configuração explícita ou headers de proxy documentados. */
export function getPublicOrigin(req, config = readConfig()) {
  const configured = parseConfiguredOrigin(config.appPublicOrigin);
  if (configured) return configured;

  const originalHost = req.get?.('x-original-host') ?? req.headers?.['x-original-host'];
  const forwardedHost = req.get?.('x-forwarded-host') ?? req.headers?.['x-forwarded-host'];
  const forwardedProto = req.get?.('x-forwarded-proto') ?? req.headers?.['x-forwarded-proto'];
  const proto = typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim().toLowerCase() : '';

  if (typeof originalHost === 'string' && validHost(originalHost)) {
    return `${proto === 'http' ? 'http' : 'https'}://${originalHost.toLowerCase()}`;
  }
  if (typeof forwardedHost === 'string' && validHost(forwardedHost, { previewOnly: true })) {
    return `${proto === 'http' ? 'http' : 'https'}://${forwardedHost.toLowerCase()}`;
  }

  const host = req.get?.('host') ?? req.headers?.host;
  if (typeof host === 'string' && validHost(host)) {
    const hostname = host.split(':')[0].replace(/^\[|\]$/g, '').toLowerCase();
    if (['localhost', '127.0.0.1', '::1'].includes(hostname)) return `http://${host}`;
  }
  return null;
}

export function createSupabaseServerClient({ req, res, config = readConfig() }) {
  if (!config.supabaseUrl || !config.supabaseAnonKey) return null;
  const origin = getPublicOrigin(req, config);
  const secure = origin?.startsWith('https://') ?? false;
  const sessionCookieOptions = {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
  };

  return createServerClient(config.supabaseUrl, config.supabaseAnonKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll() {
        return Object.entries(parseCookies(req.headers.cookie)).map(([name, value]) => ({ name, value }));
      },
      setAll(cookiesToSet) {
        for (const { name, value, options = {} } of cookiesToSet) {
          const attributes = { ...options, ...sessionCookieOptions, name };
          const pieces = [`${name}=${encodeURIComponent(value)}`, `Path=${attributes.path ?? '/'}`];
          // O Preview retorna 502 para cookies de sessão grandes com Max-Age e Expires juntos.
          // Expires preserva a validade sem emitir o atributo problemático nesse gateway.
          if (attributes.expires) pieces.push(`Expires=${new Date(attributes.expires).toUTCString()}`);
          if (attributes.httpOnly) pieces.push('HttpOnly');
          if (attributes.secure) pieces.push('Secure');
          if (attributes.sameSite) pieces.push(`SameSite=${attributes.sameSite[0].toUpperCase()}${attributes.sameSite.slice(1)}`);
          if (attributes.domain) pieces.push(`Domain=${attributes.domain}`);
          res.append('Set-Cookie', pieces.join('; '));
        }
      },
    },
  });
}

export const authCookieName = SESSION_COOKIE_NAME;

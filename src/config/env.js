function normalizePemCertificate(value) {
  const normalized = value?.trim().replace(/\\r\\n|\\n/g, '\n');
  if (!normalized) return null;

  const certificateBlock = /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g;
  return normalized.replace(certificateBlock, (_match, body) => {
    const base64 = body.replace(/\s/g, '');
    const lines = base64.match(/.{1,64}/g)?.join('\n') ?? '';
    return `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----`;
  });
}

export function readConfig(env = process.env) {
  const port = Number.parseInt(env.PORT ?? '3000', 10);

  return Object.freeze({
    port: Number.isInteger(port) && port > 0 ? port : 3000,
    nodeEnv: env.NODE_ENV ?? 'development',
    databaseUrl: env.DATABASE_URL?.trim() || null,
    databaseCaCert: normalizePemCertificate(env.SUPABASE_DB_CA_CERT),
    supabaseUrl: env.SUPABASE_URL?.trim() || null,
    supabaseAnonKey: env.SUPABASE_ANON_KEY?.trim() || null,
    initialAdminEmail: env.INITIAL_ADMIN_EMAIL?.trim() || null,
    appPublicOrigin: env.APP_PUBLIC_ORIGIN?.trim() || null,
  });
}

export function getSetupStatus(config = readConfig()) {
  return Object.freeze({
    databaseConfigured: Boolean(config.databaseUrl),
    supabaseAuthConfigured: Boolean(config.supabaseUrl && config.supabaseAnonKey),
  });
}

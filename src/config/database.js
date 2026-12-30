import { Sequelize } from 'sequelize';
import { readConfig } from './env.js';

/**
 * Retorna uma instância Sequelize apenas quando DATABASE_URL foi configurada.
 * A função não abre conexão por si só; o chamador decide quando autenticar.
 */
export function createDatabase(config = readConfig()) {
  if (!config.databaseUrl) return null;

  const ssl = {
    require: true,
    rejectUnauthorized: true,
    ...(config.databaseCaCert ? { ca: config.databaseCaCert } : {}),
  };

  return new Sequelize(config.databaseUrl, {
    dialect: 'postgres',
    logging: false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30_000,
      idle: 10_000,
      evict: 5_000,
    },
    dialectOptions: {
      ssl,
    },
  });
}

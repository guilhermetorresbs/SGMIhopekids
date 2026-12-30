import 'dotenv/config';
import { createApp } from './app.js';
import { readConfig } from './config/env.js';

const config = readConfig();
const app = createApp();
const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`SGMI Hope Kids escutando na porta ${config.port}.`);
});

function shutdown(signal) {
  console.log(`Sinal ${signal} recebido; encerrando servidor.`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { DataTypes, Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';
import { createDatabase } from '../src/config/database.js';

const database = createDatabase();

if (!database) {
  console.error('Migration não executada: configure DATABASE_URL no ambiente seguro primeiro.');
  process.exitCode = 1;
} else {
  const migrator = new Umzug({
    migrations: {
      glob: 'migrations/*.js',
      resolve: ({ name, path, context }) => ({
        name,
        up: async () => {
          const migration = await import(pathToFileURL(path).href);
          return migration.up({ queryInterface: context, DataTypes, Sequelize });
        },
        down: async () => {
          const migration = await import(pathToFileURL(path).href);
          return migration.down({ queryInterface: context, DataTypes, Sequelize });
        },
      }),
    },
    context: database.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize: database }),
    logger: console,
  });

  try {
    await database.authenticate();
    const applied = await migrator.up();
    console.log(`Migrations aplicadas: ${applied.length}.`);
  } catch (error) {
    console.error('Falha ao aplicar migrations:', error?.name ?? 'DatabaseError');
    process.exitCode = 1;
  } finally {
    await database.close();
  }
}

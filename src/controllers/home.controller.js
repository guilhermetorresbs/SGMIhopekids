import { readConfig, getSetupStatus } from '../config/env.js';

export function showHome(_req, res) {
  const setup = getSetupStatus(readConfig());
  res.set('Cache-Control', 'private, no-store, max-age=0');
  res.render('pages/home', {
    title: 'SGMI Hope Kids',
    databaseConfigured: setup.databaseConfigured,
  });
}

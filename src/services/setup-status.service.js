import { getSetupStatus, readConfig } from '../config/env.js';

export function getApplicationSetupStatus() {
  return getSetupStatus(readConfig());
}

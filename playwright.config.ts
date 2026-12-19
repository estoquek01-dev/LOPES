import { defineConfig } from '@playwright/test';

const DB = process.env.E2E_DATABASE_URL ?? 'postgresql://k3:k3dev@localhost:5432/k3_e2e';
process.env.DATABASE_URL = DB;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: 'http://localhost:3100', trace: 'off' },
  webServer: {
    command: 'npx next dev -p 3100',
    url: 'http://localhost:3100/login',
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DATABASE_URL: DB, K3_RELOGIO_FIXO: '2026-12-17T10:00:00-03:00', NEXT_DIST_DIR: '.next-e2e' },
  },
});

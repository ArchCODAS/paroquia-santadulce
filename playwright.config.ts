import { defineConfig } from '@playwright/test';

const frontend = 'http://127.0.0.1:33081';
const api = 'http://127.0.0.1:33080';
const preview = process.env.E2E_PREVIEW === '1';
const evidence = process.env.E2E_EVIDENCE_DIR;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/browser',
  workers: 1,
  timeout: 45_000,
  reporter: [
    ['list'],
    ['html', { open: 'never', ...(evidence ? { outputFolder: `${evidence}/playwright-report` } : {}) }],
    ['json', { outputFile: `${evidence || '.local/auditoria'}/playwright.json` }],
  ],
  use: {
    baseURL: frontend,
    viewport: { width: 1440, height: 900 },
    actionTimeout: 8_000,
    navigationTimeout: 15_000,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'node scripts/e2e-api.mjs',
      url: `${api}/api/health`,
      reuseExistingServer: false,
      stdout: 'pipe',
      timeout: 60_000,
    },
    {
      command: `npm run ${preview ? 'preview' : 'dev'} --prefix frontend -- --host 127.0.0.1 --port 33081 --strictPort --bypass-lock`,
      url: frontend,
      env: { VITE_API_URL: `${api}/api`, PAROQUIA_API_PORT: '33080', PAROQUIA_VITE_CACHE_DIR: 'node_modules/.vite-e2e' },
      reuseExistingServer: false,
      stdout: 'pipe',
      timeout: 60_000,
    },
  ],
});

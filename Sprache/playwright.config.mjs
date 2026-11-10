import { defineConfig } from '@playwright/test';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:8084',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 900 },
  },
  webServer: process.env.E2E_EXTERNAL_SERVER ? undefined : {
    command: `${projectDirectory}/node_modules/.bin/expo start --web --host localhost --port 8084`,
    cwd: projectDirectory,
    url: 'http://localhost:8084',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      // Las pruebas de este directorio usan la demo sin servidor.
      EXPO_PUBLIC_DATA_MODE: 'local',
      EXPO_PUBLIC_API_URL: '',
      PATH: `${projectDirectory}/node_modules/.bin:${process.env.PATH}`,
    },
  },
});
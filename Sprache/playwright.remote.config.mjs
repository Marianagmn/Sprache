import { defineConfig } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Pruebas de extremo a extremo contra el backend real (Ktor) con una base de datos temporal en
 * memoria. Verifican el contrato app ↔ API: registro, catálogo, lección, perfil y borrado.
 *   npm run test:e2e:remote
 */
const projectDirectory = dirname(fileURLToPath(import.meta.url));
const backendDirectory = resolve(projectDirectory, '../backend-to-ktor');
const API_PORT = 8098;
const WEB_PORT = 8085;

export default defineConfig({
  testDir: './e2e-remote',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 90_000,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 412, height: 900 },
  },
  webServer: [
    {
      command: './gradlew run --console=plain',
      cwd: backendDirectory,
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: {
        PORT: String(API_PORT),
        SPRACHE_DATABASE_PROVIDER: 'h2',
        SPRACHE_DB_URL: 'jdbc:h2:mem:sprache-e2e;DB_CLOSE_DELAY=-1',
        JWT_SECRET: 'e2e-only-secret-not-used-anywhere-else-0123456789',
        CORS_ORIGINS: `localhost:${WEB_PORT}`,
      },
    },
    {
      command: `${projectDirectory}/node_modules/.bin/expo start --web --host localhost --port ${WEB_PORT}`,
      cwd: projectDirectory,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        EXPO_PUBLIC_DATA_MODE: '',
        EXPO_PUBLIC_API_URL: `http://localhost:${API_PORT}/api`,
        PATH: `${projectDirectory}/node_modules/.bin:${process.env.PATH}`,
      },
    },
  ],
});

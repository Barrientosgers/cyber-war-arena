import { defineConfig } from '@playwright/test';

// E2E tests run against the built site served by `vite preview`.
export default defineConfig({
  testDir: 'tests/e2e',
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173',
    url: 'http://localhost:4173/cyber-war-arena/',
    reuseExistingServer: true,
    timeout: 120000,
  },
  use: { baseURL: 'http://localhost:4173/cyber-war-arena/' },
});

import { defineConfig } from '@playwright/test';

// E2E tests run against the built site served by `vite preview`.
export default defineConfig({
  testDir: 'tests/e2e',
  webServer: {
    command: 'npm run build && npm run preview -- --port 4399',
    url: 'http://localhost:4399/cyber-war-arena/',
    reuseExistingServer: false,
    timeout: 120000,
  },
  use: { baseURL: 'http://localhost:4399/cyber-war-arena/' },
});

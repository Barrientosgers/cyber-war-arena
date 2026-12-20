import { defineConfig } from 'vitest/config';

// base is the GitHub Pages sub-path; it is used for builds only so `npm run dev` stays at "/".
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/cyber-war-arena/' : '/',
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
}));

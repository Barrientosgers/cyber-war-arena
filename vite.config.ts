import { defineConfig } from 'vitest/config';

// base is the GitHub Pages sub-path. It applies to builds AND `vite preview` (which serves the
// build, so it needs the same base). Only `npm run dev` stays at "/".
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/cyber-war-arena/' : '/',
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
}));

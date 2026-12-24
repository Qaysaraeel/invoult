import { defineConfig } from '@playwright/test'

const out = 'node_modules/.cache/e2e'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 7,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  snapshotPathTemplate: 'test-results/prototype/{arg}{ext}',
  use: { baseURL: 'http://localhost:5199', channel: 'chrome', actionTimeout: 3_000 },
  webServer: [
    { command: 'node tests/support/fake-supabase.ts', url: 'http://127.0.0.1:5198' },
    {
      // The production build, so a running dev server is left alone.
      command: `npx vite build --outDir ${out} --emptyOutDir && npx vite preview --outDir ${out} --port 5199 --strictPort`, url: 'http://localhost:5199',
      // Overrides .env.local, so browser tests can never touch a real project.
      env: { VITE_SUPABASE_URL: 'http://127.0.0.1:5198', VITE_SUPABASE_PUBLISHABLE_KEY: 'fake' },
    },
  ],
})

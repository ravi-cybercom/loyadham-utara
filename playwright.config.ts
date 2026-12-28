import { defineConfig, devices } from '@playwright/test';

const real = !!process.env.DATABASE_URL;
// Both sites are served from a sub-folder, the way GitHub Pages does it
const serve = (dist: string, port: number) => ({
  command: `npx vite preview --outDir ${dist} --base /loyadham-utara/ --port ${port} --strictPort`,
  url: `http://localhost:${port}/loyadham-utara/`,
});
const site = (port: number) => ({ baseURL: serve('', port).url });
const pages = ['pages.spec.ts', 'flows.spec.ts', 'gujarati.spec.ts', 'dropdowns.spec.ts', 'steady.spec.ts', 'scan.spec.ts'];

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: process.env.CI ? 4 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { trace: 'retain-on-failure', timezoneId: 'Asia/Kolkata', locale: 'en-GB' },
  projects: [
    { name: 'computer', testMatch: pages, fullyParallel: true, use: { ...devices['Desktop Chrome'], ...site(4100) } },
    { name: 'phone', testMatch: pages, fullyParallel: true, use: { ...devices['Pixel 7'], ...site(4100) } },
    ...(real ? [{ name: 'real server', testMatch: 'server.spec.ts', use: { ...devices['Desktop Chrome'], ...site(4200) } }] : []),
  ],
  webServer: [
    serve('dist', 4100),
    // The site on one address and the server on another, as on GitHub Pages and Neon
    ...(real ? [serve('dist-server-site', 4200),
      { command: 'npm start', url: 'http://localhost:3001/api/health', env: { ALLOWED_ORIGINS: 'http://localhost:4200' } }] : []),
  ],
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Cloudflare builds the site by itself, so it has to know where the server is. This address is no secret:
// every browser that opens the site calls it. Without one, a build is the test version.
const SERVER = 'https://br-quiet-recipe-biganbci-api.compute.c-5.ap-southeast-1.aws.neon.tech';
if (process.env.WORKERS_CI || process.env.CF_PAGES) process.env.VITE_API_URL ||= SERVER;

export default defineConfig({
  // Relative addresses, so the site works at any path (Cloudflare serves it from /, GitHub Pages from /loyadham-utara/)
  base: './',
  // Every element goes through the site's own JSX runtime, which shows it in Gujarati when asked
  plugins: [react({ jsxImportSource: '@i18n' }), tailwindcss()],
  resolve: { alias: { '@i18n': new URL('src/i18n', import.meta.url).pathname } },
  optimizeDeps: { include: ['react/jsx-runtime'] },
  server: { proxy: { '/api': 'http://localhost:3001' } },
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 15_000 },
});

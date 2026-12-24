import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Relative addresses, so the site works at any path (GitHub Pages serves it from /loyadham-utara/)
  base: './',
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': 'http://localhost:3001' } },
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 15_000 },
});

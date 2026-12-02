import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { pdfjsData } from './tools/vite-pdfjs.mjs';
import { serviceWorker } from './tools/vite-sw.mjs';

export default defineConfig({
  base: './',
  plugins: [react(), pdfjsData(), serviceWorker()],
  server: { host: true },
  preview: { host: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});

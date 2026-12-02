import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // Server configuration only: never exposed through import.meta.env to the browser.
  const env = loadEnv(mode, process.cwd(), 'DOWNLY_');
  const proxy = {
    '/api': {
      target: env.DOWNLY_BACKEND_URL || 'http://127.0.0.1:8000',
      changeOrigin: true,
    },
  };
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: { host: true, allowedHosts: true, proxy },
    preview: { host: true, allowedHosts: true, proxy },
    test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
  };
});

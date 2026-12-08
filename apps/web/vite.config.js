import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { skApiPlugin } from './vite/apiPlugin.js';
import { skPwaPlugin } from './vite/pwaPlugin.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  plugins: [react(), skApiPlugin({ repoRoot }), skPwaPlugin()],
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // Long-lived vendor and catalogue chunks cache separately from app code.
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'state-router', test: /node_modules[\\/](@reduxjs|redux|react-redux|immer|reselect|react-router|react-router-dom|use-sync-external-store)[\\/]/ },
            // Artist articles are large and needed only on artist views: they stay a lazy chunk.
            { name: 'catalogue', test: /packages[\\/](music-engine|shared|api-contracts)[\\/](?!.*artistBios)/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
  },
});

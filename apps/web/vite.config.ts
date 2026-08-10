import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Dev-time proxy so the browser talks to /api and /live on the same
    // origin as the Vite dev server, avoiding CORS/cookie complications
    // while still hitting the real API process.
    proxy: {
      // Covers both REST (/api/...) and the WebSocket live feed
      // (/api/live) - the API mounts everything, including the websocket
      // route, under the /api prefix.
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:4000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        // Split vendor chunks so a deploy doesn't force users to
        // re-download recharts/react-query alongside app code changes.
        // Function form (rather than the object form) so it type-checks
        // across Rollup versions.
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts')) return 'charts';
            if (id.includes('@tanstack')) return 'query';
            if (id.includes('react-router') || id.includes('/react/') || id.includes('/react-dom/')) return 'vendor';
          }
        },
      },
    },
  },
});


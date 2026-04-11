import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api/auth': { target: 'http://localhost:3001', changeOrigin: true },
      '/api/donors': { target: 'http://localhost:3001', changeOrigin: true },
      '/api/inventory': { target: 'http://localhost:3002', changeOrigin: true },
      '/api/donations': { target: 'http://localhost:3002', changeOrigin: true },
      '/api/hospitals': { target: 'http://localhost:3003', changeOrigin: true },
      '/api/requests': { target: 'http://localhost:3003', changeOrigin: true },
      '/api/notifications': { target: 'http://localhost:3004', changeOrigin: true },
    },
  },
});

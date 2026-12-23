import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// the API runs on its own port, proxying /api keeps the auth cookie first-party
const proxy = { '/api': { target: 'http://localhost:5000', changeOrigin: true } };

export default defineConfig({
  plugins: [react()],
  // the server's CLIENT_URL expects this exact port
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
});

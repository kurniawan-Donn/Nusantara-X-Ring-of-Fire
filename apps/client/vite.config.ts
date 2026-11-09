import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The server's .env is the single source of truth for SERVER_PORT (process env still wins).
const serverEnvDir = fileURLToPath(new URL('../server', import.meta.url));

export default defineConfig(({ mode }) => {
  const { SERVER_PORT = '3000' } = loadEnv(mode, serverEnvDir, 'SERVER_PORT');
  // Dev proxy keeps client and server on the same origin (no CORS).
  const serverTarget = `http://127.0.0.1:${SERVER_PORT}`;

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/health': serverTarget,
        '/api': serverTarget,
        '/socket.io': { target: serverTarget, ws: true },
      },
    },
  };
});

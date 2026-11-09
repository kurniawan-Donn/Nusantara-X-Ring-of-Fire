import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev proxy keeps client and server on the same origin (no CORS). Match the server's PORT.
const serverTarget = `http://127.0.0.1:${process.env.SERVER_PORT ?? '3000'}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/health': serverTarget,
      '/socket.io': { target: serverTarget, ws: true },
    },
  },
});

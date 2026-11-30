import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base './' permite que el mismo build funcione en web, Capacitor (APK) y Electron (file://)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
});

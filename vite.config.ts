import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths so the build works inside the Capacitor WebView.
  base: './',
  build: {
    target: 'es2022',
    // Three.js makes up most of the bundle. It ships inside the APK, so one chunk is fine.
    chunkSizeWarningLimit: 800,
  },
  worker: { format: 'es' },
});

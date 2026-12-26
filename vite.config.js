import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'i-Swachh SCET',
        short_name: 'i-Swachh',
        description: 'Smart Campus Sanitation Management for SCET',
        theme_color: '#059669',
        background_color: '#F6F8FB',
        display: 'standalone',
      },
    }),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['recharts'],
          pdf: ['jspdf'],
          excel: ['xlsx'],
          scanner: ['html5-qrcode', 'qrcode.react'],
          motion: ['framer-motion'],
        },
      },
    },
  },
});

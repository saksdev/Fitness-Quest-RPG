import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';

const spaHtmlBypass = (req) => {
  if (req.method === 'GET' && req.headers.accept?.includes('text/html')) {
    return req.url;
  }
};

const apiProxyTarget = 'http://localhost:5000';

const proxyConfig = {
  '/api': {
    target: apiProxyTarget,
    changeOrigin: true,
  },
  '/signup': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
  '/login': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
  '/auth': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
  '/dashboard': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
  '/logout': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
  '/forgot-password': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
  '/reset-password': {
    target: apiProxyTarget,
    changeOrigin: true,
    bypass: spaHtmlBypass,
  },
};

export default defineConfig({
  plugins: [react(), svgr()],
  server: {
    port: 5173,
    proxy: proxyConfig,
  },
  preview: {
    port: 4173,
    proxy: proxyConfig,
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-charts': ['chart.js', 'react-chartjs-2'],
          'vendor-forms': ['formik', 'yup', 'axios'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.jsx',
  },
});

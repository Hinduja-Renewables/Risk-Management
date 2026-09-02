import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '../',
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
      }
    }
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // Split so the chart library and the on-demand spreadsheet writer
          // don't sit in the critical path with React and the router.
          if (id.includes('xlsx')) return 'xlsx';
          if (id.includes('docx-preview') || id.includes('jszip')) return 'docx-preview';
          if (id.includes('recharts') || id.includes('d3-') || id.includes('victory')) return 'charts';
          return 'vendor';
        }
      }
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
  },
});

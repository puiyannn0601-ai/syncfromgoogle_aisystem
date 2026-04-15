import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    define: {
      // 新增 n1n.ai API Key 的环境变量支持
      'process.env.N1N_API_KEY': JSON.stringify(env.N1N_API_KEY || ''),
      'import.meta.env.VITE_N1N_API_KEY': JSON.stringify(env.VITE_N1N_API_KEY || ''),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: false,
      host: '0.0.0.0',
      port: 3000,
      watch: {
        usePolling: true,
        interval: 1000
      }
    },
  };
});
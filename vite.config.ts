import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 使用相对路径 base: './'，方便直接放入 Mihomo 的 external-ui 目录部署
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
});

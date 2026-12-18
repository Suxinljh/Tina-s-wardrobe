import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 本地开发时把 API 与图片请求代理到 `wrangler dev`（默认 8787 端口）
const WORKER_ORIGIN = process.env.WORKER_ORIGIN || 'http://127.0.0.1:8787'

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  // 产物直接放到 dist/ 根目录，站点部署在独立域名 https://wardrobe.ljhsu.xin/ 的根路径
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': { target: WORKER_ORIGIN, changeOrigin: true },
      '/media': { target: WORKER_ORIGIN, changeOrigin: true },
    },
  },
})
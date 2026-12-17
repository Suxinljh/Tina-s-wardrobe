import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 本地开发时把 API 与图片请求代理到 `wrangler dev`（默认 8787 端口）
const WORKER_ORIGIN = process.env.WORKER_ORIGIN || 'http://127.0.0.1:8787'

export default defineConfig({
  base: '/wardrobe/',
  plugins: [react(), tailwindcss()],
  // 产物直接放到 dist/wardrobe/，与站点 URL 路径 /wardrobe/* 一一对应（R2 / Workers 静态资源按完整路径匹配）
  build: {
    outDir: 'dist/wardrobe',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/wardrobe/api': { target: WORKER_ORIGIN, changeOrigin: true },
      '/wardrobe/media': { target: WORKER_ORIGIN, changeOrigin: true },
    },
  },
})
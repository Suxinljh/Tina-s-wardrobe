import { api } from './api'
import type { Env } from './env'

const MEDIA_FILE_RE = /^[a-zA-Z0-9._-]+$/
const SPA_INDEX_PATH = '/wardrobe/index.html'

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const pathname = url.pathname

    // 根路径跳到站点路径
    if (pathname === '/' || pathname === '/wardrobe') {
      return Response.redirect(new URL('/wardrobe/', url).toString(), 302)
    }

    // /api/*（根路径，便于本地或调试）
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return api.fetch(request, env, ctx)
    }

    // /wardrobe/api/*（站点部署在子路径下）
    if (pathname.startsWith('/wardrobe/api/')) {
      const inner = new URL(url.toString())
      inner.pathname = pathname.slice('/wardrobe'.length)
      return api.fetch(new Request(inner.toString(), request), env, ctx)
    }

    // 图片：从 R2（app 桶 wardrobe/media/）读取
    if (pathname.startsWith('/wardrobe/media/') || pathname.startsWith('/media/')) {
      const file = decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1))
      if (!MEDIA_FILE_RE.test(file)) return new Response('Not found', { status: 404 })
      const obj = await env.BUCKET.get(`${env.MEDIA_PREFIX}${file}`)
      if (!obj) return new Response('Not found', { status: 404 })
      const headers = new Headers()
      obj.writeHttpMetadata(headers)
      headers.set('Content-Type', 'image/webp')
      headers.set('Cache-Control', 'public, max-age=31536000, immutable')
      headers.set('ETag', obj.httpEtag)
      return new Response(obj.body, { headers })
    }

    // 静态资源（Vite 产物在 dist/wardrobe/）
    const assetRes = await env.ASSETS.fetch(request)
    if (assetRes.status !== 404) return assetRes

    // SPA 回退：非资源请求统一返回 index.html，交给前端路由
    if ((request.method === 'GET' || request.method === 'HEAD') && !/\.[a-zA-Z0-9]+$/.test(pathname)) {
      const fallback = new URL(url.toString())
      fallback.pathname = SPA_INDEX_PATH
      return env.ASSETS.fetch(new Request(fallback.toString(), { method: request.method, headers: request.headers }))
    }
    return assetRes
  },
} satisfies ExportedHandler<Env>
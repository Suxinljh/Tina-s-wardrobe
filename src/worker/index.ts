import { api } from './api'
import type { Env } from './env'

const MEDIA_FILE_RE = /^[a-zA-Z0-9._-]+$/
const SPA_INDEX_PATH = '/index.html'
const LEGACY_HOST = 'app.ljhsu.xin'
const SITE_ORIGIN = 'https://wardrobe.ljhsu.xin'

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const pathname = url.pathname

    // 兼容旧地址 app.ljhsu.xin/wardrobe...：页面 301 到新域名，API / 图片仍可用
    const isLegacyPath =
      url.hostname === LEGACY_HOST && (pathname === '/wardrobe' || pathname.startsWith('/wardrobe/'))
    if (isLegacyPath) {
      if (pathname.startsWith('/wardrobe/api/')) {
        const inner = new URL(url.toString())
        inner.pathname = pathname.slice('/wardrobe'.length)
        return api.fetch(new Request(inner.toString(), request), env, ctx)
      }
      if (!pathname.startsWith('/wardrobe/media/')) {
        const suffix = pathname === '/wardrobe' ? '/' : pathname.slice('/wardrobe'.length) || '/'
        const target = new URL(SITE_ORIGIN)
        target.pathname = suffix
        target.search = url.search
        return Response.redirect(target.toString(), 301)
      }
    }

    // /api/*
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return api.fetch(request, env, ctx)
    }

    // 图片：从 R2（app 桶 wardrobe/media/）读取；兼容旧的 /wardrobe/media/ 前缀
    if (pathname.startsWith('/media/') || pathname.startsWith('/wardrobe/media/')) {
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

    // 静态资源（Vite 产物在 dist/ 根目录）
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
import { api } from './api'
import type { Env } from './env'

const MEDIA_FILE_RE = /^[a-zA-Z0-9._-]+$/
const SPA_INDEX_PATH = '/index.html'
const LEGACY_HOST = 'app.ljhsu.xin'
const SITE_ORIGIN = 'https://wardrobe.ljhsu.xin'

// Tina 360° 版本化静态资源：只开放固定目录下的固定文件名
const TINA360_MEDIA_PREFIX = '/media/tina/360-v1/'
const TINA360_R2_DIR = 'tina/360-v1/'
const TINA360_FRAME_RE = /^frame-(\d{3})\.webp$/
const TINA360_FRAME_COUNT = 120

interface Tina360Asset {
  file: string
  contentType: string
  cacheControl: string
}

function resolveTina360Asset(pathname: string): Tina360Asset | null {
  let mediaPath = pathname
  if (mediaPath.startsWith('/wardrobe/media/')) mediaPath = mediaPath.slice('/wardrobe'.length)
  if (!mediaPath.startsWith(TINA360_MEDIA_PREFIX)) return null
  const file = mediaPath.slice(TINA360_MEDIA_PREFIX.length)
  if (file === 'manifest.json') {
    return { file, contentType: 'application/json; charset=utf-8', cacheControl: 'public, max-age=300' }
  }
  const match = TINA360_FRAME_RE.exec(file)
  if (!match) return null
  const index = Number(match[1])
  if (index < 0 || index >= TINA360_FRAME_COUNT) return null
  return { file, contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' }
}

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

    // Tina 360° 版本化资源：直接从 R2 读取，不查 D1、不走 Turnstile
    const tina360Asset = resolveTina360Asset(pathname)
    if (!tina360Asset && /^(\/wardrobe)?\/media\/tina\/360-v1(\/|$)/.test(pathname)) {
      return new Response('Not found', { status: 404 })
    }
    if (tina360Asset) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
      }
      const obj = await env.BUCKET.get(`${env.MEDIA_PREFIX}${TINA360_R2_DIR}${tina360Asset.file}`)
      if (!obj) return new Response('Not found', { status: 404 })
      const headers = new Headers()
      headers.set('Content-Type', tina360Asset.contentType)
      headers.set('Cache-Control', tina360Asset.cacheControl)
      headers.set('ETag', obj.httpEtag)
      if (request.headers.get('If-None-Match') === obj.httpEtag) {
        return new Response(null, { status: 304, headers })
      }
      return new Response(request.method === 'HEAD' ? null : obj.body, { headers })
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
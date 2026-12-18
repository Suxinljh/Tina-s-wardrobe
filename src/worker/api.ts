import { Hono } from 'hono'
import type { Context } from 'hono'
import type { Env } from './env'
import {
  ADMIN_COOKIE,
  ADMIN_TTL,
  VISITOR_COOKIE,
  VISITOR_TTL,
  clearCookie,
  createToken,
  getCookie,
  setCookie,
  verifyPassword,
  verifyToken,
} from './auth'
import {
  DEFAULT_SETTINGS,
  type Asset,
  type Garment,
  type GarmentStatus,
  type ImageRef,
  type Presets,
  type Settings,
  type TinaMessage,
  type TinaProfile,
} from '../shared/types'

type Ctx = { Bindings: Env }

export const api = new Hono<Ctx>()

const STATUSES: GarmentStatus[] = ['on_sale', 'sold', 'shipped', 'returned']

// ---------- 工具 ----------

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function cleanStringArray(input: unknown, maxItems = 30, maxLen = 30): string[] | null {
  if (!Array.isArray(input)) return null
  const out: string[] = []
  for (const item of input) {
    if (typeof item !== 'string') continue
    const s = item.trim().slice(0, maxLen)
    if (s && !out.includes(s)) out.push(s)
    if (out.length >= maxItems) break
  }
  return out
}

function cleanMessages(input: unknown): TinaMessage[] | null {
  if (!Array.isArray(input)) return null
  const out: TinaMessage[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 120) : ''
    if (!text) continue
    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : `msg-${Date.now()}-${out.length}`
    out.push({ id, text, enabled: raw.enabled !== false })
    if (out.length >= 30) break
  }
  return out
}

interface GarmentRow {
  id: number
  name: string
  description: string | null
  categories: string | null
  seasons: string | null
  size: string | null
  price: number | null
  note: string | null
  status: GarmentStatus
  created_at: string
  updated_at: string
}

interface AssetRow {
  id: string
  r2_key: string
  thumb_key: string
  width: number
  height: number
  byte_size: number
  shot_at: string | null
  uploaded_at: string
}

function mapAsset(row: AssetRow): Asset {
  return {
    id: row.id,
    width: row.width,
    height: row.height,
    byteSize: row.byte_size,
    shotAt: row.shot_at,
    uploadedAt: row.uploaded_at,
  }
}

async function loadGarments(env: Env, includeNote: boolean): Promise<Garment[]> {
  const [gRes, giRes] = await Promise.all([
    env.DB.prepare('SELECT * FROM garments ORDER BY created_at DESC, id DESC').all<GarmentRow>(),
    env.DB.prepare(
      `SELECT gi.garment_id, a.id, a.width, a.height, a.shot_at
       FROM garment_images gi JOIN assets a ON a.id = gi.asset_id
       ORDER BY gi.garment_id, gi.position`,
    ).all<{ garment_id: number; id: string; width: number; height: number; shot_at: string | null }>(),
  ])
  const imageMap = new Map<number, ImageRef[]>()
  for (const row of giRes.results) {
    const list = imageMap.get(row.garment_id) ?? []
    list.push({ id: row.id, width: row.width, height: row.height, shotAt: row.shot_at })
    imageMap.set(row.garment_id, list)
  }
  return gRes.results.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    categories: parseStringArray(row.categories),
    seasons: parseStringArray(row.seasons),
    size: row.size,
    price: row.price,
    ...(includeNote ? { note: row.note } : {}),
    status: row.status,
    images: imageMap.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

async function loadGarment(env: Env, id: number): Promise<Garment | null> {
  const row = await env.DB.prepare('SELECT * FROM garments WHERE id = ?').bind(id).first<GarmentRow>()
  if (!row) return null
  const imgs = await env.DB.prepare(
    `SELECT a.id, a.width, a.height, a.shot_at
     FROM garment_images gi JOIN assets a ON a.id = gi.asset_id
     WHERE gi.garment_id = ? ORDER BY gi.position`,
  )
    .bind(id)
    .all<{ id: string; width: number; height: number; shot_at: string | null }>()
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    categories: parseStringArray(row.categories),
    seasons: parseStringArray(row.seasons),
    size: row.size,
    price: row.price,
    note: row.note,
    status: row.status,
    images: imgs.results.map((r) => ({ id: r.id, width: r.width, height: r.height, shotAt: r.shot_at })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function getSettings(env: Env): Promise<Settings> {
  const res = await env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const map = new Map(res.results.map((r) => [r.key, r.value]))
  let presets: Presets = DEFAULT_SETTINGS.presets
  let tina: TinaProfile = DEFAULT_SETTINGS.tina
  let messages: TinaMessage[] = DEFAULT_SETTINGS.messages
  try {
    if (map.has('presets')) presets = { ...DEFAULT_SETTINGS.presets, ...(JSON.parse(map.get('presets')!) as Partial<Presets>) }
  } catch {
    /* 忽略损坏的配置，回退默认值 */
  }
  try {
    if (map.has('tina')) tina = { ...DEFAULT_SETTINGS.tina, ...(JSON.parse(map.get('tina')!) as Partial<TinaProfile>) }
  } catch {
    /* 同上 */
  }
  try {
    if (map.has('messages')) messages = cleanMessages(JSON.parse(map.get('messages')!)) ?? DEFAULT_SETTINGS.messages
  } catch {
    /* 同上 */
  }
  // 兼容旧数据里以 /wardrobe/media/ 开头的头像地址
  if (tina.avatarUrl?.startsWith('/wardrobe/media/')) {
    tina = { ...tina, avatarUrl: tina.avatarUrl.replace('/wardrobe/media/', '/media/') }
  }
  return { presets, tina, messages }
}

function sessionSecret(env: Env): string {
  return env.SESSION_SECRET || 'dev-insecure-session-secret'
}

async function isVisitorVerified(c: Context<Ctx>): Promise<boolean> {
  if (!c.env.TURNSTILE_SECRET_KEY) return true
  const payload = await verifyToken(getCookie(c.req.raw, VISITOR_COOKIE), c.env.SESSION_SECRET)
  return !!payload && payload.role === 'visitor'
}

async function verifyTurnstile(secret: string, token: string, remoteIp?: string): Promise<boolean> {
  const form = new FormData()
  form.append('secret', secret)
  form.append('response', token)
  if (remoteIp) form.append('remoteip', remoteIp)
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })
    const data = (await res.json()) as { success?: boolean }
    return !!data.success
  } catch {
    return false
  }
}

// ---------- 前台公开接口 ----------

api.get('/api/public/session', async (c) => {
  if (!c.env.TURNSTILE_SECRET_KEY) {
    return c.json({ verified: true, turnstileSiteKey: null })
  }
  const verified = await isVisitorVerified(c)
  return c.json({ verified, turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || null })
})

api.post('/api/public/verify', async (c) => {
  const secret = c.env.TURNSTILE_SECRET_KEY
  if (!secret) return c.json({ verified: true })
  const body = await c.req.json<{ token?: string }>().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!token) return c.json({ error: '缺少验证令牌' }, 400)
  const ok = await verifyTurnstile(secret, token, c.req.header('CF-Connecting-IP'))
  if (!ok) return c.json({ error: '验证失败，请重试' }, 400)
  const passToken = await createToken({ role: 'visitor' }, sessionSecret(c.env), VISITOR_TTL)
  c.header('Set-Cookie', setCookie(c.req.raw, VISITOR_COOKIE, passToken, VISITOR_TTL))
  return c.json({ verified: true })
})

api.get('/api/public/site', async (c) => {
  if (!(await isVisitorVerified(c))) return c.json({ error: 'turnstile_required' }, 403)
  const [garments, settings] = await Promise.all([loadGarments(c.env, false), getSettings(c.env)])
  return c.json({ garments, settings })
})

// ---------- 管理台：登录 / 退出 ----------

interface LoginFail {
  count: number
  resetAt: number
}
const loginFails = new Map<string, LoginFail>()
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_FAILS = 10

api.post('/api/admin/login', async (c) => {
  const ip = c.req.header('CF-Connecting-IP') || 'local'
  const now = Date.now()
  const rec = loginFails.get(ip)
  if (rec && rec.resetAt > now && rec.count >= LOGIN_MAX_FAILS) {
    return c.json({ error: '尝试次数过多，请 15 分钟后再试' }, 429)
  }
  const body = await c.req.json<{ username?: unknown; password?: unknown }>().catch(() => null)
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  const expectedUser = c.env.ADMIN_USERNAME || ''
  let ok = false
  if (expectedUser && username === expectedUser) {
    ok = await verifyPassword(password, c.env.ADMIN_PASSWORD_HASH)
  }
  if (!ok) {
    const cur = rec && rec.resetAt > now ? rec : { count: 0, resetAt: now + LOGIN_WINDOW_MS }
    cur.count += 1
    loginFails.set(ip, cur)
    return c.json({ error: '用户名或密码错误' }, 401)
  }
  loginFails.delete(ip)
  const token = await createToken({ role: 'admin', sub: username }, sessionSecret(c.env), ADMIN_TTL)
  c.header('Set-Cookie', setCookie(c.req.raw, ADMIN_COOKIE, token, ADMIN_TTL))
  return c.json({ username })
})

api.post('/api/admin/logout', (c) => {
  c.header('Set-Cookie', clearCookie(c.req.raw, ADMIN_COOKIE))
  return c.json({ ok: true })
})

// ---------- 管理台：需要登录的接口 ----------

const admin = new Hono<Ctx>()

admin.use('*', async (c, next) => {
  const payload = await verifyToken(getCookie(c.req.raw, ADMIN_COOKIE), c.env.SESSION_SECRET)
  if (!payload || payload.role !== 'admin') return c.json({ error: 'unauthorized' }, 401)
  await next()
})

admin.get('/me', (c) => c.json({ username: 'tina' }))

admin.get('/state', async (c) => {
  const [garments, assetsRes, settings] = await Promise.all([
    loadGarments(c.env, true),
    c.env.DB.prepare('SELECT * FROM assets ORDER BY uploaded_at DESC, rowid DESC').all<AssetRow>(),
    getSettings(c.env),
  ])
  return c.json({ garments, assets: assetsRes.results.map(mapAsset), settings })
})

admin.post('/assets', async (c) => {
  const form = await c.req.formData().catch(() => null)
  if (!form) return c.json({ error: '请求格式错误' }, 400)
  const file = form.get('file')
  const thumb = form.get('thumb')
  if (!(file instanceof File) || !(thumb instanceof File)) return c.json({ error: '缺少图片文件' }, 400)
  if (file.type !== 'image/webp' || thumb.type !== 'image/webp') return c.json({ error: '仅支持 WebP 图片' }, 400)
  if (file.size > 4 * 1024 * 1024) return c.json({ error: '处理后的图片过大' }, 400)
  if (thumb.size > 1024 * 1024) return c.json({ error: '缩略图过大' }, 400)

  const width = Number(form.get('width'))
  const height = Number(form.get('height'))
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width > 1200) {
    return c.json({ error: '图片尺寸不合法' }, 400)
  }

  const shotRaw = form.get('shotAt')
  let shotAt: string | null = null
  if (typeof shotRaw === 'string' && shotRaw) {
    const d = new Date(shotRaw)
    if (!Number.isNaN(d.getTime())) shotAt = d.toISOString()
  }

  const id = crypto.randomUUID().replace(/-/g, '')
  const prefix = c.env.MEDIA_PREFIX
  const key = `${prefix}${id}.webp`
  const thumbKey = `${prefix}${id}_thumb.webp`
  const uploadedAt = new Date().toISOString()

  await Promise.all([
    c.env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: 'image/webp' } }),
    c.env.BUCKET.put(thumbKey, await thumb.arrayBuffer(), { httpMetadata: { contentType: 'image/webp' } }),
  ])
  await c.env.DB.prepare(
    'INSERT INTO assets (id, r2_key, thumb_key, width, height, byte_size, shot_at, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, key, thumbKey, width, height, file.size, shotAt, uploadedAt)
    .run()

  const asset: Asset = { id, width, height, byteSize: file.size, shotAt, uploadedAt }
  return c.json({ asset }, 201)
})

admin.delete('/assets/:id', async (c) => {
  const id = c.req.param('id')
  const row = await c.env.DB.prepare('SELECT * FROM assets WHERE id = ?').bind(id).first<AssetRow>()
  if (!row) return c.json({ error: '照片不存在' }, 404)
  await c.env.BUCKET.delete([row.r2_key, row.thumb_key])
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM garment_images WHERE asset_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM assets WHERE id = ?').bind(id),
  ])
  return c.json({ ok: true })
})

admin.post('/garments', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null)
  const ids = cleanStringArray(body?.imageIds, 200, 64)
  if (!ids || ids.length === 0) return c.json({ error: '请至少添加一张图片' }, 400)

  const { results: assetRows } = await c.env.DB.prepare('SELECT id FROM assets').all<{ id: string }>()
  const known = new Set(assetRows.map((r) => r.id))
  if (ids.some((id) => !known.has(id))) return c.json({ error: '存在已失效的图片，请刷新后重试' }, 400)

  const seq = await c.env.DB.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS next FROM garments').first<{ next: number }>()
  const nextId = Number(seq?.next ?? 1)

  const name =
    typeof body?.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 60)
      : `衣服${String(nextId).padStart(4, '0')}`
  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 4000) || null : null
  const categories = cleanStringArray(body?.categories) ?? []
  const seasons = cleanStringArray(body?.seasons) ?? []
  const size = typeof body?.size === 'string' && body.size.trim() ? body.size.trim().slice(0, 30) : null
  let price: number | null = null
  if (body?.price !== null && body?.price !== '' && body?.price !== undefined) {
    const p = Number(body.price)
    if (!Number.isInteger(p) || p < 0 || p > 100_000_000) return c.json({ error: '价格格式错误' }, 400)
    price = p
  }
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 2000) || null : null
  const now = new Date().toISOString()

  const statements = [
    c.env.DB.prepare(
      'INSERT INTO garments (id, name, description, categories, seasons, size, price, note, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(
      nextId,
      name,
      description,
      JSON.stringify(categories),
      JSON.stringify(seasons),
      size,
      price,
      note,
      'on_sale',
      now,
      now,
    ),
    ...ids.map((assetId, idx) =>
      c.env.DB.prepare('INSERT INTO garment_images (garment_id, asset_id, position) VALUES (?, ?, ?)').bind(nextId, assetId, idx),
    ),
  ]
  await c.env.DB.batch(statements)
  const garment = await loadGarment(c.env, nextId)
  return c.json({ garment }, 201)
})

admin.patch('/garments/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id)) return c.json({ error: '无效的编号' }, 400)
  const body = await c.req.json<Record<string, unknown>>().catch(() => null)
  if (!body || typeof body !== 'object') return c.json({ error: '请求格式错误' }, 400)

  const sets: string[] = []
  const vals: unknown[] = []
  const push = (col: string, v: unknown) => {
    sets.push(`${col} = ?`)
    vals.push(v)
  }

  if ('name' in body) {
    const n = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : ''
    if (!n) return c.json({ error: '名称不能为空' }, 400)
    push('name', n)
  }
  if ('description' in body) {
    const d = typeof body.description === 'string' ? body.description.trim().slice(0, 4000) : ''
    push('description', d || null)
  }
  if ('categories' in body) {
    const arr = cleanStringArray(body.categories)
    if (!arr) return c.json({ error: '分类格式错误' }, 400)
    push('categories', JSON.stringify(arr))
  }
  if ('seasons' in body) {
    const arr = cleanStringArray(body.seasons)
    if (!arr) return c.json({ error: '季节格式错误' }, 400)
    push('seasons', JSON.stringify(arr))
  }
  if ('size' in body) {
    const s = typeof body.size === 'string' ? body.size.trim().slice(0, 30) : ''
    push('size', s || null)
  }
  if ('price' in body) {
    if (body.price === null || body.price === '') {
      push('price', null)
    } else {
      const p = Number(body.price)
      if (!Number.isInteger(p) || p < 0 || p > 100_000_000) return c.json({ error: '价格格式错误' }, 400)
      push('price', p)
    }
  }
  if ('note' in body) {
    const s = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : ''
    push('note', s || null)
  }
  if ('status' in body) {
    if (!STATUSES.includes(body.status as GarmentStatus)) return c.json({ error: '状态不合法' }, 400)
    push('status', body.status)
  }
  if (sets.length === 0) return c.json({ error: '没有需要更新的字段' }, 400)

  push('updated_at', new Date().toISOString())
  vals.push(id)
  const result = await c.env.DB.prepare(`UPDATE garments SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...vals)
    .run()
  if (!result.meta.changes) return c.json({ error: '衣服不存在' }, 404)
  const garment = await loadGarment(c.env, id)
  return c.json({ garment })
})

admin.put('/garments/:id/images', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id)) return c.json({ error: '无效的编号' }, 400)
  const body = await c.req.json<{ imageIds?: unknown }>().catch(() => null)
  const ids = cleanStringArray(body?.imageIds, 200, 64)
  if (!ids) return c.json({ error: '图片列表格式错误' }, 400)

  const exists = await c.env.DB.prepare('SELECT id FROM garments WHERE id = ?').bind(id).first()
  if (!exists) return c.json({ error: '衣服不存在' }, 404)
  if (ids.length > 0) {
    const { results } = await c.env.DB.prepare('SELECT id FROM assets').all<{ id: string }>()
    const known = new Set(results.map((r) => r.id))
    if (ids.some((aid) => !known.has(aid))) return c.json({ error: '存在已失效的图片，请刷新后重试' }, 400)
  }

  const now = new Date().toISOString()
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM garment_images WHERE garment_id = ?').bind(id),
    ...ids.map((assetId, idx) =>
      c.env.DB.prepare('INSERT INTO garment_images (garment_id, asset_id, position) VALUES (?, ?, ?)').bind(id, assetId, idx),
    ),
    c.env.DB.prepare('UPDATE garments SET updated_at = ? WHERE id = ?').bind(now, id),
  ])
  const garment = await loadGarment(c.env, id)
  return c.json({ garment })
})

admin.delete('/garments/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id)) return c.json({ error: '无效的编号' }, 400)
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM garment_images WHERE garment_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM garments WHERE id = ?').bind(id),
  ])
  return c.json({ ok: true })
})

admin.put('/settings', async (c) => {
  const body = await c.req.json<{ presets?: Partial<Presets>; tina?: Partial<TinaProfile>; messages?: unknown }>().catch(() => null)
  if (!body || typeof body !== 'object') return c.json({ error: '请求格式错误' }, 400)
  const current = await getSettings(c.env)
  const next: Settings = {
    presets: { ...current.presets },
    tina: { ...current.tina },
    messages: current.messages.map((m) => ({ ...m })),
  }

  if (body.messages !== undefined) {
    const msgs = cleanMessages(body.messages)
    if (!msgs) return c.json({ error: '消息格式错误' }, 400)
    next.messages = msgs
  }

  if (body.presets && typeof body.presets === 'object') {
    for (const key of ['categories', 'seasons', 'sizes'] as const) {
      if (key in body.presets) {
        const arr = cleanStringArray((body.presets as Record<string, unknown>)[key])
        if (!arr || arr.length === 0) return c.json({ error: '预设选项不能为空' }, 400)
        next.presets[key] = arr
      }
    }
  }
  if (body.tina && typeof body.tina === 'object') {
    const t = body.tina
    if ('avatarUrl' in t) {
      const url = t.avatarUrl
      if (url === null || url === '') next.tina.avatarUrl = null
      else if (typeof url === 'string' && (url.startsWith('/media/') || url.startsWith('/wardrobe/media/')))
        next.tina.avatarUrl = url.replace(/^\/wardrobe\/media\//, '/media/')
      else return c.json({ error: '头像地址不合法' }, 400)
    }
    if ('heightCm' in t) {
      if (t.heightCm === null) next.tina.heightCm = null
      else {
        const v = Number(t.heightCm)
        if (!Number.isFinite(v) || v < 50 || v > 250) return c.json({ error: '身高需在 50–250 cm 之间' }, 400)
        next.tina.heightCm = Math.round(v * 10) / 10
      }
    }
    if ('weightKg' in t) {
      if (t.weightKg === null) next.tina.weightKg = null
      else {
        const v = Number(t.weightKg)
        if (!Number.isFinite(v) || v < 20 || v > 300) return c.json({ error: '体重需在 20–300 kg 之间' }, 400)
        next.tina.weightKg = Math.round(v * 10) / 10
      }
    }
    if ('note' in t) {
      next.tina.note = typeof t.note === 'string' ? t.note.trim().slice(0, 200) : ''
    }
  }

  const now = new Date().toISOString()
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    ).bind('presets', JSON.stringify(next.presets), now),
    c.env.DB.prepare(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    ).bind('tina', JSON.stringify(next.tina), now),
    c.env.DB.prepare(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    ).bind('messages', JSON.stringify(next.messages), now),
  ])
  return c.json({ settings: next })
})

admin.post('/avatar', async (c) => {
  const form = await c.req.formData().catch(() => null)
  const file = form?.get('file')
  if (!form || !(file instanceof File)) return c.json({ error: '缺少图片文件' }, 400)
  if (file.type !== 'image/webp') return c.json({ error: '仅支持 WebP 图片' }, 400)
  if (file.size > 2 * 1024 * 1024) return c.json({ error: '头像图片过大' }, 400)

  const current = await getSettings(c.env)
  const prevUrl = current.tina.avatarUrl
  const name = `avatar-${Date.now()}.webp`
  await c.env.BUCKET.put(`${c.env.MEDIA_PREFIX}${name}`, await file.arrayBuffer(), {
    httpMetadata: { contentType: 'image/webp' },
  })
  // 清理旧头像文件
  if (prevUrl) {
    const prevName = prevUrl.replace(/^\/wardrobe\/media\//, '/media/').slice('/media/'.length)
    if (prevName.startsWith('avatar-') && prevName !== name) {
      await c.env.BUCKET.delete(`${c.env.MEDIA_PREFIX}${prevName}`).catch(() => undefined)
    }
  }
  return c.json({ url: `/media/${name}` })
})

api.route('/api/admin', admin)

api.notFound((c) => c.json({ error: 'not found' }, 404))
api.onError((err, c) => {
  console.error('API error:', err)
  return c.json({ error: '服务器开小差了，请稍后再试' }, 500)
})
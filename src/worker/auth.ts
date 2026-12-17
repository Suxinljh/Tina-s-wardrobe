const encoder = new TextEncoder()

export const ADMIN_COOKIE = 'tw_admin'
export const VISITOR_COOKIE = 'tw_pass'
export const ADMIN_TTL = 60 * 60 * 24 * 7 // 7 天
export const VISITOR_TTL = 60 * 60 * 24 // 24 小时

function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i])
  return btoa(s)
}

function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function b64urlEncode(bytes: ArrayBuffer | Uint8Array): string {
  return toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : ''
  return fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + pad)
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

export async function hmacSign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data))
  return b64urlEncode(sig)
}

/** 校验 pbkdf2$<iterations>$<salt b64>$<hash b64> 格式的密码哈希 */
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  if (!stored) return false
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
  const iterations = Number(parts[1])
  if (!Number.isFinite(iterations) || iterations <= 0) return false
  try {
    const salt = fromB64(parts[2])
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256)
    return safeEqual(toB64(bits), parts[3])
  } catch {
    return false
  }
}

export async function createToken(data: Record<string, unknown>, secret: string, ttlSec: number): Promise<string> {
  const payload = b64urlEncode(
    encoder.encode(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + ttlSec })),
  )
  const sig = await hmacSign(payload, secret)
  return `${payload}.${sig}`
}

export async function verifyToken(token: string | undefined, secret: string | undefined): Promise<Record<string, unknown> | null> {
  if (!token || !secret) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const expected = await hmacSign(payload, secret)
  if (!safeEqual(sig, expected)) return null
  try {
    const obj = JSON.parse(new TextDecoder().decode(b64urlDecode(payload))) as Record<string, unknown>
    if (typeof obj.exp !== 'number' || obj.exp < Date.now() / 1000) return null
    return obj
  } catch {
    return null
  }
}

export function getCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('Cookie') || ''
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return undefined
}

export function isLocalRequest(req: Request): boolean {
  const host = new URL(req.url).hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '::1'
}

export function setCookie(req: Request, name: string, value: string, maxAge: number): string {
  const secure = isLocalRequest(req) ? '' : '; Secure'
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

export function clearCookie(req: Request, name: string): string {
  const secure = isLocalRequest(req) ? '' : '; Secure'
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
}
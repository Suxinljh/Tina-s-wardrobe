export interface Env {
  DB: D1Database
  BUCKET: R2Bucket
  ASSETS: Fetcher
  /** R2 对象前缀，例如 wardrobe/media/ */
  MEDIA_PREFIX: string
  ADMIN_USERNAME?: string
  ADMIN_PASSWORD_HASH?: string
  SESSION_SECRET?: string
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
}
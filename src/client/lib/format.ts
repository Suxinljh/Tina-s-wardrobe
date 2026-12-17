/** 分 → 人民币展示字符串（不带符号） */
export function formatPrice(cents: number | null | undefined): string | null {
  if (cents == null) return null
  return (cents / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

/** 元（字符串或数字）→ 分；非法返回 null */
export function yuanToCents(input: string): { ok: true; value: number | null } | { ok: false } {
  const s = input.trim()
  if (s === '') return { ok: true, value: null }
  const n = Number(s)
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return { ok: false }
  return { ok: true, value: Math.round(n * 100) }
}

export function centsToYuanInput(cents: number | null | undefined): string {
  if (cents == null) return ''
  return formatPrice(cents) ?? ''
}

export function formatShotAt(iso: string | null | undefined): string {
  if (!iso) return '未知拍摄时间'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '未知拍摄时间'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
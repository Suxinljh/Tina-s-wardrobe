export type GarmentStatus = 'on_sale' | 'sold' | 'shipped' | 'returned'

export const STATUS_OPTIONS: { value: GarmentStatus; label: string; short: string }[] = [
  { value: 'on_sale', label: '上架中', short: '上架中' },
  { value: 'sold', label: '卖出去了', short: '已售出' },
  { value: 'shipped', label: '发货了', short: '已发货' },
  { value: 'returned', label: '退货了', short: '已退货' },
]

export function statusLabel(status: GarmentStatus, short = false): string {
  const opt = STATUS_OPTIONS.find((s) => s.value === status) ?? STATUS_OPTIONS[0]
  return short ? opt.short : opt.label
}

/** 已卖出（含已发货）的衣物，图片上需要打「卖掉了」水印 */
export function isSoldOut(status: GarmentStatus): boolean {
  return status === 'sold' || status === 'shipped'
}

export const SOLD_OUT_WATERMARK_URL = '/sold-out.webp'

export interface ImageRef {
  id: string
  width: number
  height: number
  shotAt: string | null
}

export interface Garment {
  id: number
  name: string
  description: string | null
  categories: string[]
  seasons: string[]
  size: string | null
  price: number | null
  /** 仅管理台返回 */
  note?: string | null
  status: GarmentStatus
  images: ImageRef[]
  createdAt: string
  updatedAt: string
}

export interface Asset {
  id: string
  width: number
  height: number
  byteSize: number
  shotAt: string | null
  uploadedAt: string
}

export interface Presets {
  categories: string[]
  seasons: string[]
  sizes: string[]
}

export interface TinaProfile {
  avatarUrl: string | null
  heightCm: number | null
  weightKg: number | null
  note: string
}

export interface TinaMessage {
  id: string
  text: string
  enabled: boolean
}

export interface Settings {
  presets: Presets
  tina: TinaProfile
  /** 360 人物旁轮播的对话消息，按数组顺序轮播 */
  messages: TinaMessage[]
}

export interface AdminState {
  garments: Garment[]
  assets: Asset[]
  settings: Settings
}

export interface PublicSession {
  verified: boolean
  turnstileSiteKey: string | null
}

export interface PublicSite {
  garments: Garment[]
  settings: Settings
}

export const DEFAULT_SETTINGS: Settings = {
  presets: {
    categories: ['上装', '下装', '外套', '连衣裙', '鞋', '包', '配饰'],
    seasons: ['春', '夏', '秋', '冬'],
    sizes: ['XS', 'S', 'M', 'L', 'XL', '均码'],
  },
  tina: {
    avatarUrl: null,
    heightCm: null,
    weightKg: null,
    note: '',
  },
  messages: [
    { id: 'msg-1', text: '👋 Hi，我是 Tina', enabled: true },
    { id: 'msg-2', text: '看中哪件可以找我聊聊～', enabled: true },
    { id: 'msg-3', text: '搬家出闲置 ing…', enabled: true },
    { id: 'msg-4', text: '我 167cm、55kg，每件衣服尺码都有轻微差别～', enabled: true },
    { id: 'msg-5', text: '全部实拍，所见即所得', enabled: true },
    { id: 'msg-6', text: '衣服都整理干净、包装好啦', enabled: true },
    { id: 'msg-7', text: '喜欢哪件都可以来问我～', enabled: true },
    { id: 'msg-8', text: '有问题随时找我，我都在哦', enabled: true },
  ],
}
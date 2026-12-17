import * as exifr from 'exifr'

export interface ProcessedImage {
  file: Blob
  thumb: Blob
  width: number
  height: number
  shotAt: string | null
}

const MAX_FILE_SIZE = 20 * 1024 * 1024
const MAX_WIDTH = 1200
const THUMB_WIDTH = 400
const AVATAR_MAX_WIDTH = 600

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement
type AnyCtx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

/** 读取 EXIF 拍摄时间，返回 ISO 字符串（UTC）；读不到返回 null */
async function readShotAt(file: File): Promise<string | null> {
  try {
    const data = (await exifr.parse(file, {
      pick: [
        'DateTimeOriginal',
        'DateTimeDigitized',
        'DateTime',
        'CreateDate',
        'ModifyDate',
        'OffsetTimeOriginal',
        'OffsetTime',
      ],
      reviveValues: false,
    })) as Record<string, unknown> | undefined
    if (!data) return null
    const raw = data.DateTimeOriginal ?? data.DateTimeDigitized ?? data.DateTime ?? data.CreateDate ?? data.ModifyDate
    let d: Date | null = null
    if (raw instanceof Date) {
      d = raw
    } else if (typeof raw === 'number') {
      d = new Date(raw)
    } else if (typeof raw === 'string') {
      const m = raw.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
      if (m) {
        const offsetRaw = data.OffsetTimeOriginal ?? data.OffsetTime
        const off = typeof offsetRaw === 'string' ? offsetRaw.match(/^([+-])(\d{2}):?(\d{2})$/) : null
        if (off) {
          const sign = off[1] === '-' ? -1 : 1
          const offMin = sign * (Number(off[2]) * 60 + Number(off[3]))
          const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - offMin * 60000
          d = new Date(utc)
        } else {
          // 没有时区信息时按浏览器本地时区理解
          d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
        }
      }
    }
    if (!d || Number.isNaN(d.getTime())) return null
    const year = d.getFullYear()
    if (year < 1990 || d.getTime() > Date.now() + 365 * 24 * 3600 * 1000) return null
    return d.toISOString()
  } catch {
    return null
  }
}

async function decodeImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch {
    throw new Error('无法解码这张图片，HEIC 请在 Safari 中上传，或先转换为 JPG')
  }
}

function createCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

async function canvasToWebp(canvas: AnyCanvas, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: 'image/webp', quality })
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('图片转换失败'))
      },
      'image/webp',
      quality,
    )
  })
}

async function drawScaled(src: ImageBitmap, width: number, height: number): Promise<AnyCanvas> {
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d') as AnyCtx | null
  if (!ctx) throw new Error('当前浏览器不支持图片处理')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src as unknown as CanvasImageSource, 0, 0, width, height)
  return canvas
}

/** 压缩到宽度 ≤1200 的 WebP，并生成宽 400 的缩略图，同时解析拍摄时间 */
export async function processImage(file: File): Promise<ProcessedImage> {
  const isImage = file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name)
  if (!isImage) throw new Error('不支持的图片格式')
  if (file.size > MAX_FILE_SIZE) throw new Error('图片超过 20MB，请压缩后再上传')

  const shotAt = await readShotAt(file)
  const src = await decodeImage(file)
  try {
    if (!src.width || !src.height) throw new Error('图片尺寸异常')
    const scale = Math.min(1, MAX_WIDTH / src.width)
    const width = Math.max(1, Math.round(src.width * scale))
    const height = Math.max(1, Math.round(src.height * scale))

    const mainCanvas = await drawScaled(src, width, height)
    const mainBlob = await canvasToWebp(mainCanvas, 0.8)

    const thumbWidth = Math.min(THUMB_WIDTH, width)
    const thumbHeight = Math.max(1, Math.round(height * (thumbWidth / width)))
    const thumbCanvas = await drawScaled(src, thumbWidth, thumbHeight)
    const thumbBlob = await canvasToWebp(thumbCanvas, 0.78)

    return { file: mainBlob, thumb: thumbBlob, width, height, shotAt }
  } finally {
    src.close()
  }
}

/** 处理 Tina 头像：宽度 ≤600 的 WebP */
export async function processAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) throw new Error('不支持的图片格式')
  if (file.size > MAX_FILE_SIZE) throw new Error('图片超过 20MB，请压缩后再上传')
  const src = await decodeImage(file)
  try {
    const scale = Math.min(1, AVATAR_MAX_WIDTH / src.width)
    const width = Math.max(1, Math.round(src.width * scale))
    const height = Math.max(1, Math.round(src.height * scale))
    const canvas = await drawScaled(src, width, height)
    return await canvasToWebp(canvas, 0.85)
  } finally {
    src.close()
  }
}
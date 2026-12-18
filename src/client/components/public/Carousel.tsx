import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import type { ImageRef } from '../../../shared/types'
import { SOLD_OUT_WATERMARK_URL } from '../../../shared/types'
import { mediaUrl } from '../../lib/api'
import { LoadingImage } from '../ui/LoadingImage'

const INTERVAL_MS = 4000
const COOLDOWN_MS = 3500

export function Carousel({
  images,
  alt,
  watermarked = false,
}: {
  images: ImageRef[]
  alt: string
  watermarked?: boolean
}) {
  const count = images.length
  const [index, setIndex] = useState(0)
  const [hovering, setHovering] = useState(false)
  const [cooldown, setCooldown] = useState(false)
  const coolTimer = useRef<number | undefined>(undefined)
  const downX = useRef<number | null>(null)
  const firstId = images[0]?.id ?? ''

  useEffect(() => {
    setIndex(0)
  }, [firstId])

  useEffect(() => () => window.clearTimeout(coolTimer.current), [])

  const bump = useCallback(() => {
    setCooldown(true)
    window.clearTimeout(coolTimer.current)
    coolTimer.current = window.setTimeout(() => setCooldown(false), COOLDOWN_MS)
  }, [])

  const go = useCallback(
    (dir: number) => {
      if (count <= 1) return
      setIndex((i) => (i + dir + count) % count)
    },
    [count],
  )

  // 自动切换
  useEffect(() => {
    if (count <= 1 || hovering || cooldown) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [count, hovering, cooldown])

  if (count === 0) {
    return (
      <div className="flex aspect-[4/5] w-full items-center justify-center rounded-2xl bg-pink-100 text-sm text-pink-300">
        暂无图片
      </div>
    )
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    downX.current = e.clientX
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const startX = downX.current
    downX.current = null
    if (startX == null || count <= 1) return
    const dx = e.clientX - startX
    if (Math.abs(dx) > 40) {
      go(dx < 0 ? 1 : -1)
      bump()
    }
  }

  return (
    <div
      className="select-none"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div
        className="relative aspect-[4/5] w-full touch-pan-y overflow-hidden rounded-2xl bg-pink-100 outline-none focus-visible:ring-2 focus-visible:ring-pink-300"
        tabIndex={0}
        role="region"
        aria-label={`${alt} 图片轮播`}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            go(-1)
            bump()
          } else if (e.key === 'ArrowRight') {
            go(1)
            bump()
          }
        }}
      >
        <div
          className="flex h-full w-full transition-transform duration-300 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {images.map((img, i) => (
            <LoadingImage
              key={img.id}
              wrapperClassName="relative h-full w-full shrink-0"
              src={mediaUrl(img.id)}
              alt={`${alt} 第 ${i + 1} 张`}
              loading={i === 0 ? 'eager' : 'lazy'}
              spinnerClassName="h-6 w-6"
              className="h-full w-full object-cover"
            />
          ))}
        </div>

        {watermarked && (
          <>
            <div className="pointer-events-none absolute inset-0 bg-white/50" />
            <img
              src={SOLD_OUT_WATERMARK_URL}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 m-auto h-auto w-[39%] select-none object-contain"
            />
          </>
        )}

        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="上一张"
              onClick={() => {
                go(-1)
                bump()
              }}
              className="absolute left-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/60 text-zinc-600 opacity-0 backdrop-blur-md transition hover:bg-white/80 hover:text-pink-500 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="下一张"
              onClick={() => {
                go(1)
                bump()
              }}
              className="absolute right-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/60 text-zinc-600 opacity-0 backdrop-blur-md transition hover:bg-white/80 hover:text-pink-500 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-white/85 px-2.5 py-0.5 text-xs text-zinc-500">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto p-1.5">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              aria-label={`查看第 ${i + 1} 张`}
              onClick={() => {
                setIndex(i)
                bump()
              }}
              className={clsx(
                'h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-pink-100 transition',
                i === index ? 'ring-2 ring-pink-400 ring-offset-2 ring-offset-white' : 'opacity-55 hover:opacity-100',
              )}
            >
              <LoadingImage
                src={mediaUrl(img.id, true)}
                alt=""
                loading="lazy"
                wrapperClassName="h-full w-full"
                spinnerClassName="h-4 w-4"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
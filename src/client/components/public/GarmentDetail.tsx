import { useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { Garment, Settings, TinaProfile } from '../../../shared/types'
import { isSoldOut, statusLabel } from '../../../shared/types'
import { formatPrice } from '../../lib/format'
import { Carousel } from './Carousel'

function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(false)
  const [clamped, setClamped] = useState(text)
  const measureRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const measure = measureRef.current
    const parent = measure?.parentElement
    if (!measure || !parent) return

    const compute = () => {
      const width = parent.clientWidth
      if (width <= 0) return
      measure.style.width = `${width}px`
      const lh = parseFloat(window.getComputedStyle(measure).lineHeight) || 24
      const maxH = lh * 2 + 1
      // 末尾预留「… 展开」的宽度，保证按钮跟在第二行文字后面而不是被挤到第三行
      const suffix = '… 展开'
      measure.textContent = text
      if (measure.scrollHeight <= maxH) {
        setCanExpand(false)
        setClamped(text)
        return
      }
      let lo = 0
      let hi = text.length
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        measure.textContent = text.slice(0, mid).trimEnd() + suffix
        if (measure.scrollHeight <= maxH) lo = mid
        else hi = mid - 1
      }
      setCanExpand(true)
      setClamped(text.slice(0, lo).trimEnd() + '…')
    }

    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [text])

  return (
    <div className="relative mt-4 text-[15px] leading-relaxed text-zinc-600">
      <span className="whitespace-pre-wrap break-words">{expanded || !canExpand ? text : clamped}</span>
      {canExpand && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ml-1 inline text-pink-500 hover:text-pink-600"
        >
          {expanded ? '收起' : '展开'}
        </button>
      )}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 whitespace-pre-wrap break-words"
      />
    </div>
  )
}

function TinaCard({ tina }: { tina: TinaProfile }) {
  const hasInfo = !!(tina.avatarUrl || tina.heightCm != null || tina.weightKg != null || tina.note)
  if (!hasInfo) return null
  const metrics = [
    tina.heightCm != null ? `身高 ${tina.heightCm}cm` : null,
    tina.weightKg != null ? `体重 ${tina.weightKg}kg` : null,
  ].filter(Boolean)
  return (
    <div className="mt-6 flex items-center gap-4 rounded-2xl bg-pink-50 p-4">
      {tina.avatarUrl ? (
        <img src={tina.avatarUrl} alt="Tina" className="h-16 w-16 shrink-0 rounded-full bg-pink-100 object-cover" />
      ) : (
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-pink-200 font-sans text-2xl text-pink-600">
          T
        </div>
      )}
      <div className="min-w-0">
        <p className="font-medium text-zinc-800">
          Tina <span className="ml-1 text-xs font-normal text-zinc-400">虚拟人</span>
        </p>
        {metrics.length > 0 && <p className="mt-0.5 text-sm text-zinc-500">{metrics.join(' · ')}</p>}
        {tina.note && <p className="mt-1 text-sm leading-snug text-zinc-500">{tina.note}</p>}
      </div>
    </div>
  )
}

export function GarmentDetail({
  garment,
  settings,
  onClose,
}: {
  garment: Garment
  settings: Settings
  onClose?: () => void
}) {
  const price = formatPrice(garment.price)
  const off = garment.status !== 'on_sale'
  const hasAttrs = garment.categories.length > 0 || garment.seasons.length > 0 || !!garment.size

  return (
    <div className="group">
      <div className="relative">
        <Carousel images={garment.images} alt={garment.name} watermarked={isSoldOut(garment.status)} />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/60 text-zinc-600 opacity-0 backdrop-blur-md transition hover:bg-white/80 hover:text-pink-500 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="mt-5 px-1 pb-2">
        <div className="flex items-start justify-between gap-3">
          <h2 className="break-words font-sans text-2xl leading-tight text-zinc-900">{garment.name}</h2>
          <span
            className={
              'mt-0.5 shrink-0 rounded-full px-3 py-1 text-xs ' +
              (off ? 'bg-zinc-100 text-zinc-500' : 'bg-pink-100 text-pink-600')
            }
          >
            {off ? statusLabel(garment.status, true) : '上架中'}
          </span>
        </div>

        {price && <p className="mt-2 text-xl font-medium text-pink-500">¥{price}</p>}

        {hasAttrs && (
          <div className="mt-4 flex flex-wrap gap-2">
            {garment.categories.map((c) => (
              <span key={`c-${c}`} className="rounded-full bg-pink-50 px-3 py-1 text-sm text-pink-700">
                {c}
              </span>
            ))}
            {garment.seasons.map((s) => (
              <span key={`s-${s}`} className="rounded-full bg-pink-50 px-3 py-1 text-sm text-pink-700">
                {s}
              </span>
            ))}
            {garment.size && (
              <span className="rounded-full bg-pink-50 px-3 py-1 text-sm text-pink-700">尺码 {garment.size}</span>
            )}
          </div>
        )}

        {garment.description && <Description text={garment.description} />}

        <TinaCard tina={settings.tina} />
      </div>
    </div>
  )
}
import { useState } from 'react'
import { ChevronLeft, ChevronRight, ImageOff, Pencil } from 'lucide-react'
import clsx from 'clsx'
import type { Garment, GarmentStatus, Presets } from '../../../shared/types'
import { STATUS_OPTIONS } from '../../../shared/types'
import { formatPrice } from '../../lib/format'
import { mediaUrl } from '../../lib/api'
import { GarmentEditModal } from './GarmentEditModal'
import { LoadingImage } from '../ui/LoadingImage'
import type { ToastType } from '../ui/Toast'

interface Props {
  garments: Garment[]
  presets: Presets
  onStatusChange: (garment: Garment, status: GarmentStatus) => void
  onGarmentUpdated: (g: Garment) => void
  onGarmentDeleted: (id: number) => void
  toast: (msg: string, type?: ToastType) => void
}

export function GarmentsTab({ garments, presets, onStatusChange, onGarmentUpdated, onGarmentDeleted, toast }: Props) {
  const [editId, setEditId] = useState<number | null>(null)
  const [preview, setPreview] = useState<Record<number, number>>({})
  const editGarment = editId != null ? (garments.find((g) => g.id === editId) ?? null) : null

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
      {garments.length === 0 && (
        <div className="rounded-3xl bg-white px-6 py-20 text-center text-sm text-zinc-400">
          还没有衣服，去「图集」新增一件
        </div>
      )}

      {garments.map((g) => {
        const idx = Math.min(preview[g.id] ?? 0, Math.max(0, g.images.length - 1))
        const img = g.images[idx]
        const price = formatPrice(g.price)
        const meta = [
          price ? `¥${price}` : null,
          `${g.images.length} 张图`,
          g.categories.length > 0 ? g.categories.slice(0, 2).join(' / ') : null,
          g.seasons.length > 0 ? g.seasons.join('·') : null,
        ]
          .filter(Boolean)
          .join(' · ')

        const stepPreview = (dir: number) => {
          if (g.images.length <= 1) return
          setPreview((p) => ({ ...p, [g.id]: (idx + dir + g.images.length) % g.images.length }))
        }

        return (
          <div
            key={g.id}
            className="flex flex-col gap-4 rounded-3xl bg-white p-4 md:flex-row md:items-center md:gap-5 md:px-5"
          >
            {/* 预览小轮播（悬停出现左右箭头，仅预览不改封面） */}
            <div className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-pink-100 md:h-[76px] md:w-[76px]">
              {img ? (
                <LoadingImage src={mediaUrl(img.id, true)} alt={g.name} spinnerClassName="h-5 w-5" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center text-pink-300">
                  <ImageOff className="h-6 w-6" />
                </div>
              )}
              {g.images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="上一张图片"
                    onClick={() => stepPreview(-1)}
                    className="absolute left-0.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-zinc-600 opacity-0 transition hover:text-pink-500 group-hover:opacity-100 max-md:opacity-100"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="下一张图片"
                    onClick={() => stepPreview(1)}
                    className="absolute right-0.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-zinc-600 opacity-0 transition hover:text-pink-500 group-hover:opacity-100 max-md:opacity-100"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/40 px-1.5 text-[10px] leading-4 text-white">
                    {idx + 1}/{g.images.length}
                  </span>
                </>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-medium text-zinc-900">{g.name}</p>
              <p className="mt-1 truncate text-xs text-zinc-400">{meta}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = g.status === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (!active) onStatusChange(g, opt.value)
                    }}
                    className={clsx(
                      'rounded-full px-4 py-2 text-sm transition',
                      active
                        ? 'bg-pink-400 font-medium text-white'
                        : 'bg-pink-50 text-zinc-500 hover:bg-pink-100 hover:text-zinc-700',
                    )}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => setEditId(g.id)}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-pink-100 px-4 py-2 text-sm text-pink-600 transition hover:bg-pink-200"
            >
              <Pencil className="h-3.5 w-3.5" />
              编辑
            </button>
          </div>
        )
      })}

      {editGarment && (
        <GarmentEditModal
          garment={editGarment}
          presets={presets}
          onClose={() => setEditId(null)}
          onSaved={onGarmentUpdated}
          onDeleted={onGarmentDeleted}
          toast={toast}
        />
      )}
    </div>
  )
}
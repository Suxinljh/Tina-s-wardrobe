import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import clsx from 'clsx'
import type { DropdownOption } from './Dropdown'

interface ChipGroupProps {
  options: DropdownOption[]
  value: string[]
  onToggle: (v: string) => void
  multiple?: boolean
}

function ChipGroup({ options, value, onToggle, multiple = true }: ChipGroupProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {multiple && (
        <button
          type="button"
          onClick={() => value.length > 0 && onToggle('__all__')}
          className={clsx(
            'rounded-full px-3 py-1.5 text-sm transition',
            value.length === 0 ? 'bg-pink-400 text-white' : 'bg-pink-50 text-zinc-600 hover:bg-pink-100',
          )}
        >
          全部
        </button>
      )}
      {options.map((o) => {
        const sel = value.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={sel}
            onClick={() => onToggle(o.value)}
            className={clsx(
              'flex items-center gap-1 rounded-full px-3 py-1.5 text-sm transition',
              sel ? 'bg-pink-400 text-white' : 'bg-pink-50 text-zinc-600 hover:bg-pink-100',
            )}
          >
            {o.label}
            {sel && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
          </button>
        )
      })}
    </div>
  )
}

/** 移动端合并筛选菜单：分类、季节、排序收进一个下拉面板 */
export function FilterMenu({
  categories,
  seasons,
  selCats,
  selSeasons,
  sort,
  sortOptions,
  onCatsChange,
  onSeasonsChange,
  onSortChange,
  onClear,
}: {
  categories: DropdownOption[]
  seasons: DropdownOption[]
  selCats: string[]
  selSeasons: string[]
  sort: string
  sortOptions: DropdownOption[]
  onCatsChange: (next: string[]) => void
  onSeasonsChange: (next: string[]) => void
  onSortChange: (next: string) => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const activeCount = selCats.length + selSeasons.length
  const hasFilter = activeCount > 0

  const openPanel = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(340, window.innerWidth - 32)
    const left = Math.min(Math.max(16, r.left), window.innerWidth - 16 - width)
    setPos({ top: r.bottom + 8, left, width })
    setOpen(true)
  }

  useLayoutEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onClose = () => setOpen(false)
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  useEffect(() => {
    setOpen(false)
  }, [categories.length, seasons.length])

  const toggleMultiple = (list: string[], v: string, onChange: (next: string[]) => void) => {
    if (v === '__all__') {
      onChange([])
      return
    }
    onChange(list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  }

  return (
    <div className="shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="筛选"
        className={clsx(
          'flex items-center gap-1.5 rounded-full py-2 pl-4 pr-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-pink-300',
          hasFilter ? 'bg-pink-400 text-white hover:bg-pink-500' : 'bg-white/80 text-zinc-700 hover:bg-white',
        )}
      >
        <SlidersHorizontal className={clsx('h-4 w-4', hasFilter ? 'text-white/90' : 'text-zinc-400')} />
        <span>筛选{hasFilter ? ` · ${activeCount}` : ''}</span>
        <ChevronDown
          className={clsx(
            'h-4 w-4 transition-transform duration-200',
            hasFilter ? 'text-white/80' : 'text-zinc-400',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && pos && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="筛选条件"
          className="no-scrollbar fixed z-40 overflow-y-auto rounded-2xl bg-white/95 p-4 shadow-xl shadow-pink-200/50 ring-1 ring-pink-100 backdrop-blur-md"
          style={{
            top: pos.top,
            left: pos.left,
            width: pos.width,
            maxHeight: `calc(100dvh - ${pos.top}px - 16px)`,
          }}
        >
          {categories.length > 0 && (
            <section>
              <p className="mb-2 text-xs font-medium tracking-wide text-zinc-400">分类</p>
              <ChipGroup
                options={categories}
                value={selCats}
                onToggle={(v) => toggleMultiple(selCats, v, onCatsChange)}
              />
            </section>
          )}

          {seasons.length > 0 && (
            <section className={categories.length > 0 ? 'mt-4' : ''}>
              <p className="mb-2 text-xs font-medium tracking-wide text-zinc-400">季节</p>
              <ChipGroup
                options={seasons}
                value={selSeasons}
                onToggle={(v) => toggleMultiple(selSeasons, v, onSeasonsChange)}
              />
            </section>
          )}

          <section className="mt-4">
            <p className="mb-2 text-xs font-medium tracking-wide text-zinc-400">排序</p>
            <ChipGroup
              options={sortOptions}
              value={[sort]}
              multiple={false}
              onToggle={(v) => onSortChange(v)}
            />
          </section>

          <div className="mt-4 flex items-center gap-2 border-t border-pink-100 pt-3">
            {hasFilter && (
              <button
                type="button"
                onClick={onClear}
                className="flex items-center gap-1 rounded-full px-2 py-2 text-sm text-pink-500 transition hover:text-pink-600"
              >
                <X className="h-3.5 w-3.5" />
                清空筛选
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ml-auto rounded-full bg-pink-400 px-6 py-2 text-sm text-white transition hover:bg-pink-500"
            >
              完成
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
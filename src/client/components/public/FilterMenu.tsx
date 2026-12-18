import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import clsx from 'clsx'
import type { DropdownOption } from './Dropdown'

interface ChipGroupProps {
  options: DropdownOption[]
  value: string[]
  onToggle: (v: string) => void
}

function ChipGroup({ options, value, onToggle }: ChipGroupProps) {
  return (
    <div className="flex flex-wrap gap-2">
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

interface PanelPos {
  top: number
  left: number
  width: number
}

const PANEL_MARGIN = 12
const PANEL_GAP = 8
const PANEL_MAX_WIDTH = 340

function calcPos(rect: DOMRect): PanelPos {
  const width = Math.min(PANEL_MAX_WIDTH, window.innerWidth - PANEL_MARGIN * 2)
  const left = Math.min(Math.max(PANEL_MARGIN, rect.left), window.innerWidth - PANEL_MARGIN - width)
  const top = Math.max(PANEL_MARGIN, rect.bottom + PANEL_GAP)
  return { top, left, width }
}

/** 移动端合并筛选菜单：分类、季节、排序收进一个下拉面板 */
export function FilterMenu({
  heading,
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
  /** 传入后由标题本身作为下拉触发器（移动端合并标题与筛选） */
  heading?: ReactNode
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
  const [pos, setPos] = useState<PanelPos | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const activeCount = selCats.length + selSeasons.length
  const hasFilter = activeCount > 0

  const openPanel = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    setPos(calcPos(r))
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

    // 页面滚动 / 视口变化时跟随按钮重新定位，按钮滚出视口才收起
    let raf = 0
    const sync = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const r = btnRef.current?.getBoundingClientRect()
        if (!r) return
        if (r.bottom < 0 || r.top > window.innerHeight) {
          setOpen(false)
          return
        }
        const next = calcPos(r)
        setPos((prev) =>
          prev && prev.top === next.top && prev.left === next.left && prev.width === next.width ? prev : next,
        )
      })
    }
    const onScroll = (e: Event) => {
      // 面板内部滚动不重新定位
      if (panelRef.current?.contains(e.target as Node)) return
      sync()
    }

    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', sync)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', sync)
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
      {heading ? (
        <h1 className="font-sans text-[24px] leading-none tracking-wide text-zinc-900">
          <button
            ref={btnRef}
            type="button"
            onClick={() => (open ? setOpen(false) : openPanel())}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={hasFilter ? `筛选（已选 ${activeCount} 项）` : '筛选'}
            className="flex items-center gap-1.5 rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-pink-300"
          >
            {heading}
            <ChevronDown
              className={clsx(
                'h-5 w-5 shrink-0 transition-transform duration-200',
                open || hasFilter ? 'text-pink-400' : 'text-zinc-400',
                open && 'rotate-180',
              )}
              strokeWidth={2}
            />
          </button>
        </h1>
      ) : (
        <button
          ref={btnRef}
          type="button"
          onClick={() => (open ? setOpen(false) : openPanel())}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={hasFilter ? `筛选（已选 ${activeCount} 项）` : '筛选'}
          className={clsx(
            'grid h-8 w-8 place-items-center rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-pink-300',
            hasFilter ? 'bg-pink-400 text-white hover:bg-pink-500' : 'bg-white/80 text-zinc-500 hover:bg-white',
          )}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      )}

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
            maxHeight: `calc(100dvh - ${pos.top}px - ${PANEL_MARGIN}px)`,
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
            <div className="flex flex-col gap-1">
              {sortOptions.map((o) => {
                const sel = o.value === sort
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={sel}
                    onClick={() => onSortChange(o.value)}
                    className={clsx(
                      'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition',
                      sel ? 'bg-pink-50 font-medium text-pink-600' : 'text-zinc-600 hover:bg-pink-50',
                    )}
                  >
                    {o.label}
                    {sel && <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />}
                  </button>
                )
              })}
            </div>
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
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import clsx from 'clsx'

export interface DropdownOption {
  value: string
  label: string
}

/** 自定义样式的下拉选择：multiple 支持多选，否则为单选 */
export function Dropdown({
  ariaLabel,
  allLabel,
  options,
  value,
  onChange,
  multiple = false,
  align = 'left',
}: {
  ariaLabel: string
  allLabel: string
  options: DropdownOption[]
  value: string[]
  onChange: (next: string[]) => void
  multiple?: boolean
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const active = multiple && value.length > 0
  const selectedLabels = options.filter((o) => value.includes(o.value)).map((o) => o.label)
  const text =
    selectedLabels.length === 0
      ? allLabel
      : selectedLabels.length === 1
        ? selectedLabels[0]
        : `${selectedLabels[0]} +${selectedLabels.length - 1}`

  const toggle = (v: string) => {
    if (multiple) {
      onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
    } else {
      onChange([v])
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={clsx(
          'flex items-center gap-1.5 rounded-full py-2 pl-4 pr-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-pink-300',
          active ? 'bg-pink-400 text-white hover:bg-pink-500' : 'bg-white/80 text-zinc-700 hover:bg-white',
        )}
      >
        <span>{text}</span>
        <ChevronDown
          className={clsx(
            'h-4 w-4 transition-transform duration-200',
            active ? 'text-white/80' : 'text-zinc-400',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-multiselectable={multiple || undefined}
          className={clsx(
            'no-scrollbar absolute top-full z-30 mt-2 max-h-72 min-w-[168px] overflow-y-auto rounded-2xl bg-white/90 p-1.5 shadow-xl shadow-pink-200/50 ring-1 ring-pink-100 backdrop-blur-md',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {multiple && (
            <button
              type="button"
              onClick={() => onChange([])}
              className={clsx(
                'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition',
                value.length === 0 ? 'bg-pink-50 font-medium text-pink-600' : 'text-zinc-600 hover:bg-pink-50',
              )}
            >
              {allLabel}
              {value.length === 0 && <Check className="h-4 w-4" strokeWidth={2.5} />}
            </button>
          )}
          {options.map((o) => {
            const sel = value.includes(o.value)
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={sel}
                onClick={() => toggle(o.value)}
                className={clsx(
                  'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition',
                  sel ? 'bg-pink-50 font-medium text-pink-600' : 'text-zinc-600 hover:bg-pink-50',
                )}
              >
                {o.label}
                {sel && <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
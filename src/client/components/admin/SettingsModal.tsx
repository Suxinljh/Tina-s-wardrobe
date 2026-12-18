import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { GripVertical, Loader2, Plus, Trash2, X } from 'lucide-react'
import clsx from 'clsx'
import type { Settings, TinaMessage } from '../../../shared/types'
import { apiJson } from '../../lib/api'
import type { ToastType } from '../ui/Toast'

interface Props {
  settings: Settings
  onClose: () => void
  onSaved: (s: Settings) => void
  toast: (msg: string, type?: ToastType) => void
}

function PresetEditor({
  label,
  values,
  onChange,
}: {
  label: string
  values: string[]
  onChange: (v: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const v = draft.trim()
    if (!v) return
    if (values.includes(v)) {
      setDraft('')
      return
    }
    onChange([...values, v])
    setDraft('')
  }
  return (
    <div>
      <p className="text-sm font-medium text-zinc-700">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {values.map((v) => (
          <span key={v} className="flex items-center gap-1 rounded-full bg-pink-50 py-1 pl-3 pr-1.5 text-sm text-pink-700">
            {v}
            <button
              type="button"
              title={values.length <= 1 ? '至少保留一项' : '删除'}
              disabled={values.length <= 1}
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="grid h-5 w-5 place-items-center rounded-full text-pink-400 transition hover:bg-pink-200 hover:text-pink-600 disabled:opacity-30"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder={`添加${label}…`}
          className="min-w-0 flex-1 rounded-xl bg-pink-50 px-3 py-2 text-sm text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300"
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="rounded-xl bg-pink-100 px-4 py-2 text-sm text-pink-600 transition hover:bg-pink-200 disabled:opacity-40"
        >
          添加
        </button>
      </div>
    </div>
  )
}

function MessageEditor({
  messages,
  onChange,
}: {
  messages: TinaMessage[]
  onChange: (next: TinaMessage[]) => void
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const dragIndexRef = useRef<number | null>(null)
  dragIndexRef.current = dragIndex
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  useEffect(() => {
    if (dragIndex == null) return
    const onMove = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
      const row = el?.closest<HTMLElement>('[data-msg-index]')
      if (!row) return
      const over = Number(row.dataset.msgIndex)
      const from = dragIndexRef.current
      if (from == null || !Number.isInteger(over) || over === from) return
      const arr = [...messagesRef.current]
      if (from < 0 || from >= arr.length || over < 0 || over >= arr.length) return
      const [moved] = arr.splice(from, 1)
      arr.splice(over, 0, moved)
      onChange(arr)
      setDragIndex(over)
    }
    const onUp = () => setDragIndex(null)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragIndex, onChange])

  const onHandlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    setDragIndex(index)
  }

  const update = (index: number, patch: Partial<TinaMessage>) => {
    onChange(messages.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  }
  const remove = (index: number) => onChange(messages.filter((_, i) => i !== index))
  const add = () =>
    onChange([
      ...messages,
      { id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: '', enabled: true },
    ])

  return (
    <div>
      <p className="text-sm font-medium text-zinc-700">轮播消息</p>
      <p className="mt-1 text-xs text-zinc-400">显示在 360 人物旁的对话气泡里，拖动左侧手柄调整顺序；关闭开关后不再展示。</p>

      <div className="mt-3 flex flex-col gap-2">
        {messages.length === 0 && (
          <div className="rounded-2xl bg-pink-50/70 px-4 py-6 text-center text-sm text-zinc-400">
            还没有消息，点下方「添加消息」开始
          </div>
        )}
        {messages.map((m, index) => (
          <div
            key={m.id}
            data-msg-index={index}
            className={clsx(
              'flex items-center gap-2 rounded-2xl bg-pink-50/70 p-2 transition',
              dragIndex === index && 'opacity-70 ring-2 ring-pink-300',
            )}
          >
            <button
              type="button"
              aria-label="拖动调整顺序"
              title="拖动调整顺序"
              onPointerDown={(e) => onHandlePointerDown(e, index)}
              className="grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-zinc-400 transition hover:text-pink-400 active:cursor-grabbing"
            >
              <GripVertical className="h-4 w-4" />
            </button>
            <input
              value={m.text}
              onChange={(e) => update(index, { text: e.target.value })}
              maxLength={120}
              placeholder="输入消息内容…"
              className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2 text-sm text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300"
            />
            <button
              type="button"
              role="switch"
              aria-checked={m.enabled}
              aria-label={m.enabled ? '停用该消息' : '启用该消息'}
              title={m.enabled ? '已启用，点击停用' : '已停用，点击启用'}
              onClick={() => update(index, { enabled: !m.enabled })}
              className={clsx(
                'relative h-5 w-9 shrink-0 rounded-full transition',
                m.enabled ? 'bg-pink-400' : 'bg-zinc-200',
              )}
            >
              <span
                className={clsx(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
                  m.enabled ? 'left-[18px]' : 'left-0.5',
                )}
              />
            </button>
            <button
              type="button"
              aria-label="删除消息"
              title="删除"
              onClick={() => remove(index)}
              className="grid h-9 w-8 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:text-red-500"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={add}
        className="mt-3 flex items-center gap-1.5 rounded-full bg-pink-100 px-4 py-1.5 text-sm text-pink-600 transition hover:bg-pink-200"
      >
        <Plus className="h-4 w-4" />
        添加消息
      </button>
    </div>
  )
}

const inputCls =
  'w-full rounded-2xl bg-pink-50 px-4 py-2.5 text-[15px] text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300'

type SettingsTab = 'basic' | 'messages'

const SETTINGS_TABS: { value: SettingsTab; label: string }[] = [
  { value: 'basic', label: '基础设置' },
  { value: 'messages', label: '消息设置' },
]

export function SettingsModal({ settings, onClose, onSaved, toast }: Props) {
  const [tab, setTab] = useState<SettingsTab>('basic')
  const [categories, setCategories] = useState(settings.presets.categories)
  const [seasons, setSeasons] = useState(settings.presets.seasons)
  const [sizes, setSizes] = useState(settings.presets.sizes)
  const [heightCm, setHeightCm] = useState(settings.tina.heightCm != null ? String(settings.tina.heightCm) : '')
  const [weightKg, setWeightKg] = useState(settings.tina.weightKg != null ? String(settings.tina.weightKg) : '')
  const [note, setNote] = useState(settings.tina.note)
  const [messages, setMessages] = useState<TinaMessage[]>(settings.messages ?? [])
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (saving) return
    const parseOptional = (raw: string, min: number, max: number, label: string): number | null | 'error' => {
      if (raw.trim() === '') return null
      const v = Number(raw)
      if (!Number.isFinite(v) || v < min || v > max) {
        toast(`${label}需在 ${min}–${max} 之间`, 'error')
        return 'error'
      }
      return v
    }
    const h = parseOptional(heightCm, 50, 250, '身高')
    if (h === 'error') return
    const w = parseOptional(weightKg, 20, 300, '体重')
    if (w === 'error') return

    setSaving(true)
    try {
      const res = await apiJson<{ settings: Settings }>('/api/admin/settings', 'PUT', {
        presets: { categories, seasons, sizes },
        tina: { heightCm: h, weightKg: w, note },
        messages: messages.map((m) => ({ ...m, text: m.text.trim() })).filter((m) => m.text),
      })
      onSaved(res.settings)
      toast('设置已保存', 'success')
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-900/25 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="设置"
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-4">
          <h3 className="text-lg font-medium text-zinc-900">设置</h3>
          <div className="flex items-center gap-1 rounded-full bg-pink-50 p-1" role="tablist" aria-label="设置分类">
            {SETTINGS_TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => setTab(t.value)}
                className={clsx(
                  'rounded-full px-3.5 py-1 text-sm transition',
                  tab === t.value ? 'bg-white font-medium text-pink-600 shadow-sm' : 'text-zinc-500 hover:text-pink-500',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'basic' && (
          <div className="mt-5 space-y-5">
            <div>
              <p className="text-sm font-medium text-zinc-700">Tina 虚拟人</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-zinc-500">身高（cm）</span>
                  <input
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    inputMode="decimal"
                    placeholder="如 162"
                    className={inputCls + ' mt-1.5'}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-zinc-500">体重（kg）</span>
                  <input
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    inputMode="decimal"
                    placeholder="如 48"
                    className={inputCls + ' mt-1.5'}
                  />
                </label>
              </div>
              <label className="mt-3 block">
                <span className="text-xs text-zinc-500">一句话文案（选填）</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={200}
                  placeholder="例如：日常穿 M 码，供大家参考～"
                  className={inputCls + ' mt-1.5'}
                />
              </label>
            </div>

            <div className="h-px bg-pink-50" />

            <PresetEditor label="分类" values={categories} onChange={setCategories} />
            <PresetEditor label="季节" values={seasons} onChange={setSeasons} />
            <PresetEditor label="尺码" values={sizes} onChange={setSizes} />
            <p className="text-xs text-zinc-400">修改预设只影响之后的可选项，不会改动已保存的衣服。</p>
          </div>
        )}

        {tab === 'messages' && (
          <div className="mt-5">
            <MessageEditor messages={messages} onChange={setMessages} />
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-pink-50 px-4 py-2 text-sm text-zinc-500 transition hover:bg-pink-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-full bg-pink-400 px-5 py-2 text-sm font-medium text-white transition hover:bg-pink-500 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
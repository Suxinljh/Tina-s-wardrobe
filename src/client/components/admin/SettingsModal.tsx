import { useRef, useState } from 'react'
import { Loader2, Upload, X } from 'lucide-react'
import type { Settings } from '../../../shared/types'
import { apiFetch, apiJson } from '../../lib/api'
import { processAvatar } from '../../lib/image'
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

const inputCls =
  'w-full rounded-2xl bg-pink-50 px-4 py-2.5 text-[15px] text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300'

export function SettingsModal({ settings, onClose, onSaved, toast }: Props) {
  const [categories, setCategories] = useState(settings.presets.categories)
  const [seasons, setSeasons] = useState(settings.presets.seasons)
  const [sizes, setSizes] = useState(settings.presets.sizes)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(settings.tina.avatarUrl)
  const [heightCm, setHeightCm] = useState(settings.tina.heightCm != null ? String(settings.tina.heightCm) : '')
  const [weightKg, setWeightKg] = useState(settings.tina.weightKg != null ? String(settings.tina.weightKg) : '')
  const [note, setNote] = useState(settings.tina.note)
  const [saving, setSaving] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  const uploadAvatar = async (file: File) => {
    if (avatarBusy) return
    setAvatarBusy(true)
    try {
      const blob = await processAvatar(file)
      const form = new FormData()
      form.append('file', blob, 'avatar.webp')
      const res = await apiFetch<{ url: string }>('/api/admin/avatar', { method: 'POST', body: form })
      setAvatarUrl(res.url)
      toast('头像已上传，记得点保存', 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : '头像上传失败', 'error')
    } finally {
      setAvatarBusy(false)
    }
  }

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
        tina: { avatarUrl, heightCm: h, weightKg: w, note },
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
        <h3 className="text-lg font-medium text-zinc-900">设置</h3>

        <div className="mt-5 space-y-5">
          <div>
            <p className="text-sm font-medium text-zinc-700">Tina 虚拟人</p>
            <div className="mt-3 flex items-center gap-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-pink-100">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Tina 头像" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center font-serif text-2xl text-pink-500">T</div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarBusy}
                  className="flex w-fit items-center gap-1.5 rounded-full bg-pink-100 px-4 py-1.5 text-sm text-pink-600 transition hover:bg-pink-200 disabled:opacity-50"
                >
                  {avatarBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {avatarUrl ? '更换头像' : '上传头像'}
                </button>
                {avatarUrl && (
                  <button type="button" onClick={() => setAvatarUrl(null)} className="w-fit text-xs text-zinc-400 hover:text-red-500">
                    移除头像
                  </button>
                )}
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*,.heic,.heif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) void uploadAvatar(f)
                  }}
                />
              </div>
            </div>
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
            disabled={saving || avatarBusy}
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
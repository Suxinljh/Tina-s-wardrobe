import { useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import type { Garment, Presets } from '../../../shared/types'
import { apiJson } from '../../lib/api'
import { centsToYuanInput, yuanToCents } from '../../lib/format'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import type { ToastType } from '../ui/Toast'

interface Props {
  garment: Garment
  presets: Presets
  onClose: () => void
  onSaved: (g: Garment) => void
  onDeleted: (id: number) => void
  toast: (msg: string, type?: ToastType) => void
}

function unique(...lists: (string | null | undefined)[][]): string[] {
  const out: string[] = []
  for (const list of lists) for (const v of list) if (v && !out.includes(v)) out.push(v)
  return out
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'rounded-full px-3.5 py-1.5 text-sm transition',
        active ? 'bg-pink-400 text-white' : 'bg-pink-50 text-zinc-600 hover:bg-pink-100',
      )}
    >
      {children}
    </button>
  )
}

const inputCls =
  'w-full rounded-2xl bg-pink-50 px-4 py-2.5 text-[15px] text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300'

export function GarmentEditModal({ garment, presets, onClose, onSaved, onDeleted, toast }: Props) {
  const [name, setName] = useState(garment.name)
  const [description, setDescription] = useState(garment.description ?? '')
  const [categories, setCategories] = useState<string[]>(garment.categories)
  const [seasons, setSeasons] = useState<string[]>(garment.seasons)
  const [size, setSize] = useState<string | null>(garment.size)
  const [price, setPrice] = useState(centsToYuanInput(garment.price))
  const [note, setNote] = useState(garment.note ?? '')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const categoryOptions = unique(presets.categories, garment.categories)
  const seasonOptions = unique(presets.seasons, garment.seasons)
  const sizeOptions = unique(presets.sizes, garment.size ? [garment.size] : [])

  const toggle = (arr: string[], set: (v: string[]) => void, value: string) => {
    set(arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value])
  }

  const save = async () => {
    if (saving) return
    if (!name.trim()) {
      toast('名称不能为空', 'error')
      return
    }
    const priceRes = yuanToCents(price)
    if (!priceRes.ok) {
      toast('价格格式不正确，请输入非负数字', 'error')
      return
    }
    setSaving(true)
    try {
      const { garment: updated } = await apiJson<{ garment: Garment }>(
        `/api/admin/garments/${garment.id}`,
        'PATCH',
        {
          name: name.trim(),
          description,
          categories,
          seasons,
          size,
          price: priceRes.value,
          note,
        },
      )
      onSaved(updated)
      toast('已保存', 'success')
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async () => {
    if (deleting) return
    setDeleting(true)
    try {
      await apiJson<{ ok: boolean }>(`/api/admin/garments/${garment.id}`, 'DELETE', {})
      onDeleted(garment.id)
      toast('已删除', 'success')
      setConfirmDelete(false)
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : '删除失败', 'error')
      setDeleting(false)
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-900/25 p-4"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={`编辑 ${garment.name}`}
      >
        <div
          className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-medium text-zinc-900">编辑衣服</h3>
            <span className="text-xs text-zinc-400">共 {garment.images.length} 张图 · 图片在「图集」中调整</span>
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <label className="text-sm font-medium text-zinc-700">
                名称 <span className="text-pink-400">*</span>
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={16}
                placeholder="衣服名称"
                className={inputCls + ' mt-2'}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-zinc-700">描述</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={64}
                rows={3}
                placeholder="面料、版型、搭配灵感…"
                className={inputCls + ' mt-2 resize-y'}
              />
            </div>

            <div>
              <p className="text-sm font-medium text-zinc-700">分类</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {categoryOptions.map((opt) => (
                  <Chip key={opt} active={categories.includes(opt)} onClick={() => toggle(categories, setCategories, opt)}>
                    {opt}
                  </Chip>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-zinc-700">季节</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {seasonOptions.map((opt) => (
                  <Chip key={opt} active={seasons.includes(opt)} onClick={() => toggle(seasons, setSeasons, opt)}>
                    {opt}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-medium text-zinc-700">尺码</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sizeOptions.map((opt) => (
                    <Chip key={opt} active={size === opt} onClick={() => setSize(size === opt ? null : opt)}>
                      {opt}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-zinc-700">价格（¥）</label>
                <input
                  value={price}
                  onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                  inputMode="numeric"
                  placeholder="选填"
                  className={inputCls + ' mt-2'}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-zinc-700">
                备注 <span className="text-xs font-normal text-zinc-400">仅自己可见，不在前台展示</span>
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={64}
                rows={2}
                placeholder="入手渠道、尺码感受、瑕疵说明…"
                className={inputCls + ' mt-2 resize-y'}
              />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex items-center gap-1.5 rounded-full bg-red-50 px-4 py-2 text-sm text-red-500 transition hover:bg-red-100"
            >
              <Trash2 className="h-4 w-4" />
              删除
            </button>
            <div className="flex items-center gap-2">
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
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="删除这件衣服？"
        message={`「${garment.name}」将被永久删除，不可恢复。图片仍保留在图集中。`}
        confirmText={deleting ? '删除中…' : '删除'}
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void doDelete()}
      />
    </>
  )
}
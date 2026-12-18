import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Loader2, Plus, Trash2, Upload } from 'lucide-react'
import clsx from 'clsx'
import type { Asset, Garment, Presets } from '../../../shared/types'
import { formatShotAt } from '../../lib/format'
import { mediaUrl } from '../../lib/api'
import { LoadingImage } from '../ui/LoadingImage'
import type { ToastType } from '../ui/Toast'

export interface DraftInfo {
  name: string
  description: string
  categories: string[]
  seasons: string[]
  size: string | null
  price: string
  note: string
}

export interface EditDraft extends DraftInfo {
  garmentId: number | null
  isNew: boolean
  images: string[]
  initialImages: string[]
  initialInfo: DraftInfo
}

interface DragState {
  kind: 'assets' | 'editImage'
  assetIds: string[]
  fromIndex: number
  x: number
  y: number
  over: 'edit' | 'gallery' | null
}

type Pending =
  | { kind: 'asset'; assetId: string; startX: number; startY: number; moved: boolean }
  | { kind: 'editImage'; assetId: string; index: number; startX: number; startY: number; moved: boolean }
  | { kind: 'marquee'; startX: number; startY: number; moved: boolean }

interface GalleryTabProps {
  assets: Asset[]
  garments: Garment[]
  presets: Presets
  editing: EditDraft | null
  saving: boolean
  busyCount: number
  onSave: () => void
  onCancel: () => void
  onRequestEdit: (garment: Garment) => void
  onRequestNew: () => void
  onUpdateDraft: (patch: Partial<DraftInfo>) => void
  onAddAssetsToDraft: (ids: string[]) => void
  onReorderDraft: (from: number, to: number) => void
  onRemoveDraftImage: (assetId: string) => void
  onUploadAssets: (files: File[]) => void
  onUploadIntoDraft: (files: File[]) => void
  onDeleteAsset: (asset: Asset) => void
  toast: (msg: string, type?: ToastType) => void
}

function unique(...lists: (string | null | undefined)[][]): string[] {
  const out: string[] = []
  for (const list of lists) for (const v of list) if (v && !out.includes(v)) out.push(v)
  return out
}

function InfoChip({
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

const fieldCls =
  'w-full rounded-xl bg-pink-50 px-3.5 py-2 text-sm text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300'

function DraftInfoEditor({
  draft,
  presets,
  onUpdate,
}: {
  draft: DraftInfo
  presets: Presets
  onUpdate: (patch: Partial<DraftInfo>) => void
}) {
  const categoryOptions = useMemo(() => unique(presets.categories, draft.categories), [presets.categories, draft.categories])
  const seasonOptions = useMemo(() => unique(presets.seasons, draft.seasons), [presets.seasons, draft.seasons])
  const sizeOptions = useMemo(() => unique(presets.sizes, draft.size ? [draft.size] : []), [presets.sizes, draft.size])

  const toggleMulti = (key: 'categories' | 'seasons', value: string) => {
    const list = draft[key]
    onUpdate({ [key]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] })
  }

  return (
    <div className="mt-4 border-t border-pink-50 pt-4">
      {/* 第一行：名称、价格、备注、描述 */}
      <div className="grid gap-3 md:grid-cols-4">
        <label className="block">
          <span className="text-xs text-zinc-500">
            名称 <span className="text-pink-400">*</span>
          </span>
          <input
            value={draft.name}
            onChange={(e) => onUpdate({ name: e.target.value })}
            maxLength={16}
            placeholder="衣服名称"
            className={fieldCls + ' mt-1.5'}
          />
        </label>
        <label className="block">
          <span className="text-xs text-zinc-500">价格（人民币）</span>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-zinc-400">¥</span>
            <input
              value={draft.price}
              onChange={(e) => onUpdate({ price: e.target.value.replace(/[^\d]/g, '').slice(0, 8) })}
              inputMode="numeric"
              placeholder="选填"
              className={fieldCls + ' pl-7'}
            />
          </div>
        </label>
        <label className="block">
          <span className="text-xs text-zinc-500">
            备注 <span className="text-[11px] text-zinc-400">仅自己可见</span>
          </span>
          <textarea
            value={draft.note}
            onChange={(e) => onUpdate({ note: e.target.value })}
            maxLength={64}
            rows={2}
            placeholder="入手渠道、尺码感受…"
            className={fieldCls + ' mt-1.5 resize-y'}
          />
        </label>
        <label className="block">
          <span className="text-xs text-zinc-500">描述</span>
          <textarea
            value={draft.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            maxLength={64}
            rows={2}
            placeholder="面料、版型、搭配灵感…"
            className={fieldCls + ' mt-1.5 resize-y'}
          />
        </label>
      </div>

      {/* 第二行：分类、季节、尺码 */}
      <div className="mt-3 flex flex-wrap items-start gap-x-8 gap-y-3">
        <div>
          <p className="text-xs text-zinc-500">分类</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {categoryOptions.map((opt) => (
              <InfoChip key={opt} active={draft.categories.includes(opt)} onClick={() => toggleMulti('categories', opt)}>
                {opt}
              </InfoChip>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs text-zinc-500">季节</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {seasonOptions.map((opt) => (
              <InfoChip key={opt} active={draft.seasons.includes(opt)} onClick={() => toggleMulti('seasons', opt)}>
                {opt}
              </InfoChip>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs text-zinc-500">尺码</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {sizeOptions.map((opt) => (
              <InfoChip key={opt} active={draft.size === opt} onClick={() => onUpdate({ size: draft.size === opt ? null : opt })}>
                {opt}
              </InfoChip>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function GalleryTab(props: GalleryTabProps) {
  const {
    assets,
    garments,
    presets,
    editing,
    saving,
    busyCount,
    onSave,
    onCancel,
    onRequestEdit,
    onRequestNew,
    onUpdateDraft,
    onAddAssetsToDraft,
    onReorderDraft,
    onRemoveDraftImage,
    onUploadAssets,
    onUploadIntoDraft,
    onDeleteAsset,
    toast,
  } = props

  const [selected, setSelected] = useState<string[]>([])
  const [drag, setDrag] = useState<DragState | null>(null)
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  const [fileOver, setFileOver] = useState(false)

  const galleryRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const draftInputRef = useRef<HTMLInputElement>(null)

  const pendingRef = useRef<Pending | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const latest = useRef({ selected, editing, onAddAssetsToDraft, onReorderDraft, onRemoveDraftImage, toast })
  latest.current = { selected, editing, onAddAssetsToDraft, onReorderDraft, onRemoveDraftImage, toast }

  // 点击任意图片即多选切换（无需 Cmd/Ctrl，桌面与触屏一致）
  const toggleSelect = useCallback((assetId: string) => {
    setSelected((prev) => (prev.includes(assetId) ? prev.filter((x) => x !== assetId) : [...prev, assetId]))
  }, [])

  // 当前编辑衣服中已有的图片（控制拖拽/选择）
  const draftSet = useMemo(() => new Set(editing?.images ?? []), [editing?.images])
  // 所有已保存衣服中用到的图片（用于「已添加」标记）
  const usedBy = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const g of garments) {
      for (const img of g.images) {
        const list = map.get(img.id)
        if (list) list.push(g.name)
        else map.set(img.id, [g.name])
      }
    }
    return map
  }, [garments])

  // 切换编辑对象时，清掉指向不存在照片的选中
  useEffect(() => {
    setSelected((prev) => prev.filter((id) => assets.some((a) => a.id === id)))
  }, [assets])

  // 全局指针事件：拖拽（图集 → 编辑区、编辑区内排序/拖出）与框选
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = pendingRef.current
      if (!p) return

      if (p.kind === 'asset') {
        if (!p.moved && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 5) return
        if (!p.moved) {
          p.moved = true
          const cur = latest.current
          const ids = cur.selected.includes(p.assetId) ? cur.selected : [p.assetId]
          if (!cur.selected.includes(p.assetId)) setSelected([p.assetId])
          dragRef.current = { kind: 'assets', assetIds: ids, fromIndex: -1, x: e.clientX, y: e.clientY, over: null }
        }
        const d = dragRef.current!
        d.x = e.clientX
        d.y = e.clientY
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
        d.over = el?.closest('[data-drop="edit"]') && latest.current.editing ? 'edit' : null
        setDrag({ ...d })
        return
      }

      if (p.kind === 'editImage') {
        if (!p.moved && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 5) return
        if (!p.moved) {
          p.moved = true
          dragRef.current = {
            kind: 'editImage',
            assetIds: [p.assetId],
            fromIndex: p.index,
            x: e.clientX,
            y: e.clientY,
            over: null,
          }
        }
        const d = dragRef.current!
        d.x = e.clientX
        d.y = e.clientY
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
        const inGallery = !!el?.closest('[data-drop="gallery"]')
        const inEdit = !!el?.closest('[data-drop="edit"]')
        if (inGallery) {
          d.over = 'gallery'
        } else if (inEdit && latest.current.editing) {
          d.over = 'edit'
          const tile = el?.closest<HTMLElement>('[data-edit-index]')
          if (tile) {
            const overIndex = Number(tile.dataset.editIndex)
            const len = latest.current.editing.images.length
            if (Number.isInteger(overIndex) && overIndex >= 0 && overIndex < len && overIndex !== d.fromIndex) {
              latest.current.onReorderDraft(d.fromIndex, overIndex)
              d.fromIndex = overIndex
            }
          }
        } else {
          d.over = null
        }
        setDrag({ ...d })
        return
      }

      if (p.kind === 'marquee') {
        if (!p.moved && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 4) return
        p.moved = true
        setMarquee({ x1: p.startX, y1: p.startY, x2: e.clientX, y2: e.clientY })
        const rect = {
          left: Math.min(p.startX, e.clientX),
          top: Math.min(p.startY, e.clientY),
          right: Math.max(p.startX, e.clientX),
          bottom: Math.max(p.startY, e.clientY),
        }
        const container = galleryRef.current
        if (!container) return
        const ids: string[] = []
        container.querySelectorAll<HTMLElement>('[data-asset-tile]').forEach((tile) => {
          const r = tile.getBoundingClientRect()
          const hit = !(r.right < rect.left || r.left > rect.right || r.bottom < rect.top || r.top > rect.bottom)
          const id = tile.dataset.assetId
          if (hit && id) ids.push(id)
        })
        setSelected(ids)
      }
    }

    const onUp = () => {
      const p = pendingRef.current
      pendingRef.current = null
      if (!p) return

      if (p.kind === 'asset') {
        if (!p.moved) {
          toggleSelect(p.assetId)
          return
        }
        const d = dragRef.current
        dragRef.current = null
        setDrag(null)
        if (d && d.over === 'edit' && latest.current.editing) {
          latest.current.onAddAssetsToDraft(d.assetIds)
          setSelected([])
        }
        return
      }

      if (p.kind === 'editImage') {
        if (!p.moved) return
        const d = dragRef.current
        dragRef.current = null
        setDrag(null)
        if (d && d.over === 'gallery') {
          latest.current.onRemoveDraftImage(p.assetId)
          latest.current.toast('已从当前衣服移除', 'info')
        }
        return
      }

      if (p.kind === 'marquee') {
        setMarquee(null)
        if (!p.moved) setSelected([])
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [toggleSelect])

  // 空白处按下开始框选；按住 Shift 时从任意位置（包括图片上）拖拽也可框选
  const onGalleryPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const target = e.target as HTMLElement
    if (target.closest('button')) return
    if (target.closest('[data-asset-tile]') && !e.shiftKey) return
    e.preventDefault()
    setMarquee(null)
    pendingRef.current = { kind: 'marquee', startX: e.clientX, startY: e.clientY, moved: false }
  }

  const onTilePointerDown = (e: React.PointerEvent, assetId: string) => {
    const target = e.target as HTMLElement
    if (target.closest('button')) return
    if (e.shiftKey) return // 交给图集容器开启框选
    const isAdded = draftSet.has(assetId)
    if (e.pointerType !== 'mouse') {
      // 触摸：点按多选切换
      if (!isAdded) {
        e.stopPropagation()
        toggleSelect(assetId)
      }
      return
    }
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    if (isAdded) return
    pendingRef.current = {
      kind: 'asset',
      assetId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    }
  }

  const onEditImagePointerDown = (e: React.PointerEvent, assetId: string, index: number) => {
    const target = e.target as HTMLElement
    if (target.closest('button')) return
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    e.preventDefault()
    pendingRef.current = {
      kind: 'editImage',
      assetId,
      index,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    }
  }

  const addable = editing ? selected.filter((id) => !editing.images.includes(id)) : []
  const addSelectedToDraft = () => {
    if (addable.length === 0) return
    onAddAssetsToDraft(addable)
    setSelected([])
  }

  const handleFiles = (files: FileList | null, cb: (files: File[]) => void) => {
    const list = Array.from(files ?? []).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    if (list.length > 0) cb(list)
  }

  const draggingAssets = drag?.kind === 'assets' && drag.over === 'edit'
  const draggingEditImage = drag?.kind === 'editImage'
  const draggingOut = draggingEditImage && drag?.over === 'gallery'

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
      <div className="no-scrollbar flex min-w-0 flex-1 flex-col gap-4 lg:h-[calc(100vh-190px)] lg:overflow-y-auto">
        {/* 图集区 */}
        <section
          className={clsx(
            'flex min-h-0 flex-1 flex-col rounded-3xl bg-white p-4 transition md:p-5',
            draggingOut && 'ring-4 ring-pink-300',
            fileOver && 'ring-4 ring-pink-300',
          )}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault()
              setFileOver(true)
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setFileOver(false)
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return
            e.preventDefault()
            setFileOver(false)
            handleFiles(e.dataTransfer.files, onUploadAssets)
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-medium text-zinc-800">图集</h2>
              <span className="text-xs text-zinc-400">
                {assets.length} 张{selected.length > 0 ? ` · 已选 ${selected.length}` : ''}
              </span>
              {busyCount > 0 && (
                <span className="flex items-center gap-1 text-xs text-pink-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  处理中 {busyCount}
                </span>
              )}
              {draggingOut && <span className="text-xs text-pink-500">拖到图集即可移除</span>}
              <span className="hidden text-xs text-zinc-400 lg:inline">空白处拖拽框选 · Shift 拖拽任意框选 · 点击图片多选</span>
            </div>
            <div className="flex items-center gap-2">
              {editing && (
                <button
                  type="button"
                  onClick={addSelectedToDraft}
                  disabled={addable.length === 0}
                  className="rounded-full bg-pink-100 px-4 py-1.5 text-sm text-pink-600 transition hover:bg-pink-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  加入当前衣服{addable.length > 0 ? ` (${addable.length})` : ''}
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-pink-400 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-pink-500"
              >
                <Upload className="h-4 w-4" />
                上传照片
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.heic,.heif"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleFiles(e.target.files, onUploadAssets)
                  e.target.value = ''
                }}
              />
            </div>
          </div>

          <div
            ref={galleryRef}
            data-drop="gallery"
            onPointerDown={onGalleryPointerDown}
            className="no-scrollbar mt-3 min-h-0 max-h-[46vh] flex-1 select-none overflow-y-auto pb-1 pr-1 lg:max-h-none"
          >
            {assets.length === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-3xl bg-pink-50 text-center">
                <p className="text-sm text-zinc-400">还没有照片，点击「上传照片」或把图片拖到这里</p>
                <p className="text-xs text-zinc-400">支持 JPG / PNG / WebP / HEIC，自动压缩为 WebP（宽 ≤1200）</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8">
                {assets.map((asset) => {
                  const isSelected = selected.includes(asset.id)
                  const inDraft = draftSet.has(asset.id)
                  const owners = usedBy.get(asset.id) ?? []
                  const ownerLabels = [...owners]
                  if (inDraft && editing && !ownerLabels.includes(editing.name)) {
                    ownerLabels.push(editing.isNew ? '新建衣服' : editing.name)
                  }
                  const isUsed = ownerLabels.length > 0
                  return (
                    <div
                      key={asset.id}
                      data-asset-tile
                      data-asset-id={asset.id}
                      title={isUsed ? `已添加至：${ownerLabels.join('、')}` : undefined}
                      onPointerDown={(e) => onTilePointerDown(e, asset.id)}
                      className={clsx(
                        'group relative aspect-square overflow-hidden rounded-2xl bg-pink-100',
                        !inDraft && 'cursor-pointer',
                        isSelected && 'ring-4 ring-pink-400 ring-offset-2 ring-offset-white',
                      )}
                    >
                      <LoadingImage
                        src={mediaUrl(asset.id, true)}
                        alt={asset.shotAt ? formatShotAt(asset.shotAt) : '图集照片'}
                        loading="lazy"
                        spinnerClassName="h-5 w-5"
                        className="h-full w-full object-cover"
                        loadedClassName={isUsed ? 'opacity-60' : undefined}
                      />
                      {isUsed && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/40">
                          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-pink-500">
                            已添加
                          </span>
                        </div>
                      )}
                      {isSelected && (
                        <span className="pointer-events-none absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-pink-400 text-white">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      )}
                      <button
                        type="button"
                        title="删除照片"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation()
                          onDeleteAsset(asset)
                        }}
                        className="absolute left-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-zinc-500 opacity-0 transition hover:text-red-500 group-hover:opacity-100 max-md:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <span className="pointer-events-none absolute inset-x-0 bottom-0 hidden bg-gradient-to-t from-black/50 to-transparent px-2 pb-1.5 pt-5 text-[10px] text-white group-hover:block">
                        拍摄于 {formatShotAt(asset.shotAt)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* 编辑区 */}
        <section
          data-drop="edit"
          className={clsx(
            'shrink-0 rounded-3xl p-4 transition md:p-5',
            editing ? 'bg-white' : 'bg-pink-100/60',
            editing && draggingAssets && 'bg-pink-50 ring-4 ring-pink-300',
          )}
        >
          {!editing ? (
            <div className="flex min-h-[104px] items-center justify-center text-center text-sm text-zinc-400">
              点击下方「新增」新建一件衣服，或选择已有衣服继续编辑
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium text-zinc-800">{editing.isNew ? '新建衣服' : editing.name}</span>
                  <span className="hidden text-xs text-zinc-400 sm:inline">拖入图片 · 拖拽排序 · 拖回图集移除 · 首张为封面</span>
                  <span className="text-xs text-pink-500 sm:hidden">点选多张照片后点「加入当前衣服」</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-full bg-pink-50 px-4 py-1.5 text-sm text-zinc-500 transition hover:bg-pink-100"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || editing.images.length === 0}
                    className="rounded-full bg-pink-400 px-5 py-1.5 text-sm font-medium text-white transition hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {saving ? '保存中…' : '保存'}
                  </button>
                </div>
              </div>

              <div className="no-scrollbar mt-3 flex min-h-[96px] items-center gap-3 overflow-x-auto pb-1">
                {editing.images.length === 0 && (
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-pink-50 text-xs text-zinc-400">
                    拖入图片
                  </div>
                )}
                {editing.images.map((assetId, idx) => (
                  <div
                    key={assetId}
                    data-edit-index={idx}
                    onPointerDown={(e) => onEditImagePointerDown(e, assetId, idx)}
                    className={clsx(
                      'group relative h-24 w-24 shrink-0 select-none overflow-hidden rounded-2xl bg-pink-100',
                      'cursor-grab active:cursor-grabbing',
                      drag?.kind === 'editImage' && drag.fromIndex === idx && 'opacity-40',
                    )}
                  >
                    <LoadingImage
                      src={mediaUrl(assetId, true)}
                      alt=""
                      spinnerClassName="h-4 w-4"
                      className="h-full w-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="pointer-events-none absolute left-1 top-1 rounded-full bg-pink-400 px-2 py-0.5 text-[10px] font-medium text-white">
                        封面
                      </span>
                    )}
                    <button
                      type="button"
                      title="移除"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        onRemoveDraftImage(assetId)
                      }}
                      className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-white/90 text-zinc-500 opacity-0 transition hover:text-red-500 group-hover:opacity-100 max-md:opacity-100"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  title="上传并添加图片"
                  onClick={() => draftInputRef.current?.click()}
                  className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl bg-pink-50 text-pink-400 transition hover:bg-pink-100 hover:text-pink-500"
                >
                  <Plus className="h-7 w-7" />
                </button>
                <input
                  ref={draftInputRef}
                  type="file"
                  accept="image/*,.heic,.heif"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleFiles(e.target.files, onUploadIntoDraft)
                    e.target.value = ''
                  }}
                />
              </div>

              <DraftInfoEditor draft={editing} presets={presets} onUpdate={onUpdateDraft} />
            </>
          )}
        </section>
      </div>

      {/* 右侧衣服列表 */}
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:h-[calc(100vh-190px)] lg:w-[300px] lg:shrink-0 xl:w-[330px]">
        <div className="no-scrollbar max-h-[52vh] min-h-0 flex-1 overflow-y-auto rounded-3xl bg-white p-3 lg:max-h-none">
          {garments.length === 0 && !editing?.isNew ? (
            <p className="px-4 py-10 text-center text-sm text-zinc-400">还没有衣服，点下方「新增」开始</p>
          ) : (
            <div className="flex flex-col gap-3">
              {garments.map((g) => {
                const isEditing = editing?.garmentId === g.id
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onRequestEdit(g)}
                    className={clsx(
                      'block w-full rounded-2xl p-3 text-left transition',
                      isEditing
                        ? 'bg-pink-100/80 outline-2 outline-dashed outline-pink-300'
                        : 'bg-pink-50 hover:bg-pink-100/70',
                    )}
                  >
                    <div className="flex gap-1.5">
                      {[0, 1, 2].map((i) => {
                        const img = g.images[i]
                        return img ? (
                          <LoadingImage
                            key={img.id}
                            src={mediaUrl(img.id, true)}
                            alt=""
                            wrapperClassName="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-pink-100"
                            spinnerClassName="h-4 w-4"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div key={i} className="h-14 w-14 rounded-xl bg-pink-100/70" />
                        )
                      })}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-zinc-800">{g.name}</span>
                      <span className={clsx('shrink-0 text-xs', isEditing ? 'text-pink-500' : 'text-zinc-400')}>
                        {isEditing ? '编辑中' : '已添加'}
                      </span>
                    </div>
                  </button>
                )
              })}

              {editing?.isNew && (
                <div className="rounded-2xl bg-pink-100/80 p-3 outline-2 outline-dashed outline-pink-300">
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map((i) => {
                      const assetId = editing.images[i]
                      return assetId ? (
                        <LoadingImage
                          key={assetId}
                          src={mediaUrl(assetId, true)}
                          alt=""
                          wrapperClassName="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-pink-100"
                          spinnerClassName="h-4 w-4"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div key={i} className="h-14 w-14 rounded-xl bg-pink-100/70" />
                      )
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-zinc-800">{editing.name}</span>
                    <span className="shrink-0 text-xs text-pink-500">编辑中</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        </aside>

      {/* 悬浮在页面底部中间的新增按钮 */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
        <button
          type="button"
          onClick={onRequestNew}
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-pink-50/90 px-7 py-3 text-base font-medium text-zinc-700 ring-1 ring-pink-100 backdrop-blur-md transition hover:bg-pink-100 hover:text-pink-600"
        >
          <Plus className="h-5 w-5" />
          新增
        </button>
      </div>

      {/* 拖拽时的浮动预览 */}
      {drag && (
        <div
          className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2"
          style={{ left: drag.x, top: drag.y }}
        >
          <div className="relative h-20 w-20 overflow-hidden rounded-2xl bg-pink-100 ring-2 ring-pink-400">
            <img src={mediaUrl(drag.assetIds[0], true)} alt="" className="h-full w-full object-cover opacity-90" />
            {drag.assetIds.length > 1 && (
              <span className="absolute right-1 top-1 rounded-full bg-pink-400 px-1.5 text-xs text-white">
                {drag.assetIds.length}
              </span>
            )}
          </div>
        </div>
      )}

      {/* 框选矩形 */}
      {marquee && (
        <div
          className="pointer-events-none fixed z-40 rounded-lg bg-pink-300/15 ring-1 ring-pink-400"
          style={{
            left: Math.min(marquee.x1, marquee.x2),
            top: Math.min(marquee.y1, marquee.y2),
            width: Math.abs(marquee.x2 - marquee.x1),
            height: Math.abs(marquee.y2 - marquee.y1),
          }}
        />
      )}
    </div>
  )
}
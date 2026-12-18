import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2, LogOut, Settings as SettingsIcon } from 'lucide-react'
import clsx from 'clsx'
import type { AdminState, Asset, Garment, GarmentStatus, Settings } from '../../shared/types'
import { statusLabel } from '../../shared/types'
import { ApiError, apiFetch, apiGet, apiJson } from '../lib/api'
import { processImage } from '../lib/image'
import { centsToYuanInput, yuanToCents } from '../lib/format'
import { GalleryTab, type DraftInfo, type EditDraft } from '../components/admin/GalleryTab'
import { GarmentsTab } from '../components/admin/GarmentsTab'
import { SettingsModal } from '../components/admin/SettingsModal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { ToastView, useToast } from '../components/ui/Toast'

type PendingSwitch = { type: 'garment'; garment: Garment } | { type: 'new' }

function pickInfo(d: DraftInfo): DraftInfo {
  return {
    name: d.name,
    description: d.description,
    categories: d.categories,
    seasons: d.seasons,
    size: d.size,
    price: d.price,
    note: d.note,
  }
}

function draftDirty(draft: EditDraft | null): boolean {
  if (!draft) return false
  const info = pickInfo(draft)
  const infoDirty = JSON.stringify(info) !== JSON.stringify(pickInfo(draft.initialInfo))
  if (draft.isNew) return draft.images.length > 0 || infoDirty
  return (
    infoDirty ||
    draft.images.length !== draft.initialImages.length ||
    draft.images.some((id, i) => id !== draft.initialImages[i])
  )
}

export default function AdminPage() {
  const navigate = useNavigate()
  const { toast, showToast } = useToast()
  const [status, setStatus] = useState<'loading' | 'ok' | 'denied' | 'error'>('loading')
  const [loadError, setLoadError] = useState('')
  const [state, setState] = useState<AdminState | null>(null)
  const [editing, setEditing] = useState<EditDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyCount, setBusyCount] = useState(0)
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null)
  const [pendingCancel, setPendingCancel] = useState(false)
  const [pendingDeleteAsset, setPendingDeleteAsset] = useState<Asset | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'garments' ? 'garments' : 'gallery'

  const stateRef = useRef(state)
  stateRef.current = state
  const editingRef = useRef(editing)
  editingRef.current = editing

  const loadState = useCallback(async () => {
    setLoadError('')
    try {
      const s = await apiGet<AdminState>('/api/admin/state')
      setState(s)
      setStatus('ok')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setStatus('denied')
      } else {
        setLoadError(e instanceof Error ? e.message : '加载失败')
        setStatus('error')
      }
    }
  }, [])

  useEffect(() => {
    void loadState()
  }, [loadState])

  // ---------- 编辑草稿 ----------

  const enterEditGarment = (g: Garment) => {
    const ids = g.images.map((i) => i.id)
    const info: DraftInfo = {
      name: g.name,
      description: g.description ?? '',
      categories: g.categories,
      seasons: g.seasons,
      size: g.size,
      price: centsToYuanInput(g.price),
      note: g.note ?? '',
    }
    setEditing({ garmentId: g.id, isNew: false, ...info, images: ids, initialImages: ids, initialInfo: info })
  }

  const enterNewDraft = () => {
    const garments = stateRef.current?.garments ?? []
    const maxId = garments.reduce((m, g) => Math.max(m, g.id), 0)
    const info: DraftInfo = {
      name: `衣服${String(maxId + 1).padStart(4, '0')}`,
      description: '',
      categories: [],
      seasons: [],
      size: null,
      price: '',
      note: '',
    }
    setEditing({ garmentId: null, isNew: true, ...info, images: [], initialImages: [], initialInfo: info })
  }

  const onUpdateDraft = (patch: Partial<DraftInfo>) => {
    setEditing((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  const onRequestEdit = (g: Garment) => {
    if (editingRef.current?.garmentId === g.id) return
    if (draftDirty(editingRef.current)) {
      setPendingSwitch({ type: 'garment', garment: g })
      return
    }
    enterEditGarment(g)
  }

  const onRequestNew = () => {
    if (editingRef.current?.isNew) return
    if (draftDirty(editingRef.current)) {
      setPendingSwitch({ type: 'new' })
      return
    }
    enterNewDraft()
  }

  const saveEditing = async (): Promise<boolean> => {
    const draft = editingRef.current
    if (!draft) return false
    if (draft.images.length === 0) {
      showToast('请至少添加一张图片', 'error')
      return false
    }
    const name = draft.name.trim()
    if (!name) {
      showToast('名称不能为空', 'error')
      return false
    }
    const priceRes = yuanToCents(draft.price)
    if (!priceRes.ok) {
      showToast('价格格式不正确，请输入非负数字', 'error')
      return false
    }
    const info = {
      name,
      description: draft.description,
      categories: draft.categories,
      seasons: draft.seasons,
      size: draft.size,
      price: priceRes.value,
      note: draft.note,
    }
    setSaving(true)
    try {
      if (draft.isNew) {
        const { garment } = await apiJson<{ garment: Garment }>('/api/admin/garments', 'POST', {
          imageIds: draft.images,
          ...info,
        })
        setState((s) => (s ? { ...s, garments: [garment, ...s.garments] } : s))
      } else if (draft.garmentId != null) {
        await apiJson<{ garment: Garment }>(`/api/admin/garments/${draft.garmentId}`, 'PATCH', info)
        const { garment } = await apiJson<{ garment: Garment }>(
          `/api/admin/garments/${draft.garmentId}/images`,
          'PUT',
          { imageIds: draft.images },
        )
        setState((s) => (s ? { ...s, garments: s.garments.map((g) => (g.id === garment.id ? garment : g)) } : s))
      }
      setEditing(null)
      showToast('已保存', 'success')
      return true
    } catch (e) {
      showToast(e instanceof Error ? e.message : '保存失败', 'error')
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleSaveAndSwitch = async () => {
    const target = pendingSwitch
    if (!target) return
    const ok = await saveEditing()
    if (!ok) return
    setPendingSwitch(null)
    if (target.type === 'new') enterNewDraft()
    else enterEditGarment(target.garment)
  }

  const handleDiscardAndSwitch = () => {
    const target = pendingSwitch
    setEditing(null)
    setPendingSwitch(null)
    if (!target) return
    if (target.type === 'new') enterNewDraft()
    else enterEditGarment(target.garment)
  }

  const onCancelEditing = () => {
    if (draftDirty(editingRef.current)) {
      setPendingCancel(true)
      return
    }
    setEditing(null)
  }

  const onAddAssetsToDraft = (ids: string[]) => {
    setEditing((prev) => {
      if (!prev) return prev
      const fresh = ids.filter((id) => !prev.images.includes(id))
      if (fresh.length === 0) return prev
      return { ...prev, images: [...prev.images, ...fresh] }
    })
  }

  const onReorderDraft = (from: number, to: number) => {
    setEditing((prev) => {
      if (!prev) return prev
      if (from === to || from < 0 || from >= prev.images.length || to < 0 || to >= prev.images.length) return prev
      const arr = [...prev.images]
      const [moved] = arr.splice(from, 1)
      arr.splice(to, 0, moved)
      return { ...prev, images: arr }
    })
  }

  const onRemoveDraftImage = (assetId: string) => {
    setEditing((prev) => (prev ? { ...prev, images: prev.images.filter((id) => id !== assetId) } : prev))
  }

  // ---------- 上传 ----------

  const uploadFiles = async (files: File[], intoDraft: boolean) => {
    setBusyCount((n) => n + files.length)
    for (const file of files) {
      try {
        const processed = await processImage(file)
        const form = new FormData()
        form.append('file', processed.file, 'image.webp')
        form.append('thumb', processed.thumb, 'thumb.webp')
        form.append('width', String(processed.width))
        form.append('height', String(processed.height))
        if (processed.shotAt) form.append('shotAt', processed.shotAt)
        const { asset } = await apiFetch<{ asset: Asset }>('/api/admin/assets', { method: 'POST', body: form })
        setState((s) => (s ? { ...s, assets: [asset, ...s.assets] } : s))
        if (intoDraft) {
          setEditing((prev) =>
            prev
              ? prev.images.includes(asset.id)
                ? prev
                : { ...prev, images: [...prev.images, asset.id] }
              : prev,
          )
        }
      } catch (e) {
        showToast(`${file.name}：${e instanceof Error ? e.message : '上传失败'}`, 'error')
      } finally {
        setBusyCount((n) => Math.max(0, n - 1))
      }
    }
  }

  // ---------- 照片删除 ----------

  const confirmDeleteAsset = async () => {
    const asset = pendingDeleteAsset
    if (!asset) return
    setPendingDeleteAsset(null)
    try {
      await apiJson<{ ok: boolean }>(`/api/admin/assets/${asset.id}`, 'DELETE', {})
      setState((s) =>
        s
          ? {
              ...s,
              assets: s.assets.filter((a) => a.id !== asset.id),
              garments: s.garments.map((g) => ({ ...g, images: g.images.filter((i) => i.id !== asset.id) })),
            }
          : s,
      )
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              images: prev.images.filter((id) => id !== asset.id),
              initialImages: prev.initialImages.filter((id) => id !== asset.id),
            }
          : prev,
      )
      showToast('已删除照片', 'success')
    } catch (e) {
      showToast(e instanceof Error ? e.message : '删除失败', 'error')
    }
  }

  // ---------- 衣服 ----------

  const changeStatus = async (garment: Garment, next: GarmentStatus) => {
    setState((s) => (s ? { ...s, garments: s.garments.map((g) => (g.id === garment.id ? { ...g, status: next } : g)) } : s))
    try {
      const { garment: updated } = await apiJson<{ garment: Garment }>(
        `/api/admin/garments/${garment.id}`,
        'PATCH',
        { status: next },
      )
      setState((s) => (s ? { ...s, garments: s.garments.map((g) => (g.id === updated.id ? updated : g)) } : s))
      showToast(`已标记为「${statusLabel(next)}」`, 'success')
    } catch (e) {
      setState((s) => (s ? { ...s, garments: s.garments.map((g) => (g.id === garment.id ? garment : g)) } : s))
      showToast(e instanceof Error ? e.message : '状态更新失败', 'error')
    }
  }

  const onGarmentUpdated = (g: Garment) => {
    setState((s) => (s ? { ...s, garments: s.garments.map((x) => (x.id === g.id ? g : x)) } : s))
  }

  const onGarmentDeleted = (id: number) => {
    setState((s) => (s ? { ...s, garments: s.garments.filter((g) => g.id !== id) } : s))
    setEditing((prev) => (prev && prev.garmentId === id ? null : prev))
  }

  const logout = async () => {
    try {
      await apiJson('/api/admin/logout', 'POST', {})
    } catch {
      /* 忽略退出失败 */
    }
    navigate('/admin/login', { replace: true })
  }

  const switchTab = (next: 'gallery' | 'garments') => {
    if (next === tab) return
    if (next === 'gallery') setSearchParams({}, { replace: true })
    else setSearchParams({ tab: 'garments' }, { replace: true })
  }

  if (status === 'denied') return <Navigate to="/admin/login" replace />
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-pink-50">
        <Loader2 className="h-6 w-6 animate-spin text-pink-400" />
      </div>
    )
  }
  if (status === 'error' || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-pink-50 px-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center">
          <p className="text-sm text-zinc-500">{loadError || '加载失败'}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              void loadState()
            }}
            className="mt-4 rounded-full bg-pink-400 px-5 py-2 text-sm text-white hover:bg-pink-500"
          >
            重试
          </button>
        </div>
      </div>
    )
  }

  const pendingDeleteUsed = pendingDeleteAsset
    ? state.garments.filter((g) => g.images.some((i) => i.id === pendingDeleteAsset.id)).length
    : 0

  return (
    <div className="min-h-screen bg-pink-50">
      <header className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-3 px-4 pb-4 pt-6 md:px-8">
        <h1 className="font-sans text-2xl tracking-wide text-zinc-900">
          Tina's <span className="text-pink-400">衣橱</span>
        </h1>
        <span className="rounded-full bg-white px-3 py-1 text-xs text-zinc-500">管理台</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-full bg-white p-1">
            <button
              type="button"
              onClick={() => switchTab('gallery')}
              className={clsx(
                'rounded-full px-5 py-1.5 text-sm font-medium transition',
                tab === 'gallery' ? 'bg-pink-300/70 text-zinc-900' : 'text-zinc-500 hover:text-zinc-800',
              )}
            >
              图集
            </button>
            <button
              type="button"
              onClick={() => switchTab('garments')}
              className={clsx(
                'rounded-full px-5 py-1.5 text-sm font-medium transition',
                tab === 'garments' ? 'bg-pink-300/70 text-zinc-900' : 'text-zinc-500 hover:text-zinc-800',
              )}
            >
              衣服
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="设置"
            aria-label="设置"
            className="grid h-9 w-9 place-items-center rounded-full bg-white text-zinc-500 transition hover:text-pink-500"
          >
            <SettingsIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            title="退出登录"
            aria-label="退出登录"
            className="grid h-9 w-9 place-items-center rounded-full bg-white text-zinc-500 transition hover:text-pink-500"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1500px] px-4 pb-16 md:px-8">
        {loadError && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm text-zinc-500">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadState()}
              className="shrink-0 rounded-full bg-pink-100 px-4 py-1.5 text-pink-600 transition hover:bg-pink-200"
            >
              重试
            </button>
          </div>
        )}

        {tab === 'gallery' && (
          <GalleryTab
            assets={state.assets}
            garments={state.garments}
            presets={state.settings.presets}
            editing={editing}
            saving={saving}
            busyCount={busyCount}
            onSave={() => void saveEditing()}
            onCancel={onCancelEditing}
            onRequestEdit={onRequestEdit}
            onRequestNew={onRequestNew}
            onUpdateDraft={onUpdateDraft}
            onAddAssetsToDraft={onAddAssetsToDraft}
            onReorderDraft={onReorderDraft}
            onRemoveDraftImage={onRemoveDraftImage}
            onUploadAssets={(files) => void uploadFiles(files, false)}
            onUploadIntoDraft={(files) => void uploadFiles(files, true)}
            onDeleteAsset={(asset) => setPendingDeleteAsset(asset)}
            toast={showToast}
          />
        )}

        {tab === 'garments' && (
          <GarmentsTab
            garments={state.garments}
            presets={state.settings.presets}
            onStatusChange={(g, s) => void changeStatus(g, s)}
            onGarmentUpdated={onGarmentUpdated}
            onGarmentDeleted={onGarmentDeleted}
            toast={showToast}
          />
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          settings={state.settings}
          onClose={() => setSettingsOpen(false)}
          onSaved={(s: Settings) => setState((prev) => (prev ? { ...prev, settings: s } : prev))}
          toast={showToast}
        />
      )}

      <ConfirmDialog
        open={!!pendingSwitch}
        title="当前衣服还没保存"
        message="要先保存正在编辑的衣服，再切换吗？"
        onCancel={() => {
          if (!saving) setPendingSwitch(null)
        }}
      >
        <button
          type="button"
          onClick={() => void handleSaveAndSwitch()}
          disabled={saving}
          className="rounded-full bg-pink-400 py-2.5 text-sm font-medium text-white transition hover:bg-pink-500 disabled:opacity-50"
        >
          {saving ? '保存中…' : '保存并切换'}
        </button>
        <button
          type="button"
          onClick={handleDiscardAndSwitch}
          disabled={saving}
          className="rounded-full bg-pink-50 py-2.5 text-sm text-zinc-600 transition hover:bg-pink-100 disabled:opacity-50"
        >
          放弃修改
        </button>
        <button
          type="button"
          onClick={() => setPendingSwitch(null)}
          disabled={saving}
          className="py-2 text-sm text-zinc-400 transition hover:text-zinc-600"
        >
          取消
        </button>
      </ConfirmDialog>

      <ConfirmDialog
        open={pendingCancel}
        title="放弃未保存的修改？"
        message="退出后，刚刚对图片和衣服信息的调整不会保留。"
        confirmText="放弃修改"
        danger
        onCancel={() => setPendingCancel(false)}
        onConfirm={() => {
          setPendingCancel(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={!!pendingDeleteAsset}
        title="删除这张照片？"
        message={
          pendingDeleteUsed > 0
            ? `这张照片已被 ${pendingDeleteUsed} 件衣服使用，删除后将从这些衣服中移除，且不可恢复。`
            : '删除后不可恢复。'
        }
        confirmText="删除"
        danger
        onCancel={() => setPendingDeleteAsset(null)}
        onConfirm={() => void confirmDeleteAsset()}
      />

      <ToastView toast={toast} />
    </div>
  )
}
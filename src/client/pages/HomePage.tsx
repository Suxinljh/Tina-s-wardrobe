import { Link } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, apiGet, mediaUrl } from '../lib/api'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { Garment, PublicSession, PublicSite } from '../../shared/types'
import { isSoldOut, statusLabel, SOLD_OUT_WATERMARK_URL } from '../../shared/types'
import { Character360Viewer } from '../components/public/Character360Viewer'
import { Dropdown } from '../components/public/Dropdown'
import { XiaohongshuIcon, XIAOHONGSHU_PROFILE_URL } from '../components/public/XiaohongshuIcon'
import { FilterMenu } from '../components/public/FilterMenu'
import { GarmentDetail } from '../components/public/GarmentDetail'
import { TurnstileGate } from '../components/public/TurnstileGate'
import { LoadingImage } from '../components/ui/LoadingImage'
import { ToastView, useToast } from '../components/ui/Toast'

const TINA_360_BASE_URL = '/media/tina/360-v1'
const TINA_360_FRAME_COUNT = 120
const FIG_CONTROLS_KEY = 'tina-wardrobe:fig-controls-visible'

function TinaSpeechBubble({ messages }: { messages: string[] }) {
  const [index, setIndex] = useState(0)
  const count = messages.length

  useEffect(() => {
    setIndex(0)
  }, [count])

  useEffect(() => {
    if (count <= 1) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), 4200)
    return () => window.clearInterval(timer)
  }, [count])

  if (count === 0) return null
  const current = messages[index % count]
  return (
    <div className="pointer-events-none absolute bottom-full right-0 mb-2 w-max max-w-[240px]">
      <div
        key={`${index}-${current}`}
        className="animate-bubble-in relative rounded-2xl bg-white px-3.5 py-2 text-xs leading-relaxed text-zinc-600 shadow-md shadow-pink-200/50 ring-1 ring-pink-100"
      >
        {current}
        <span className="absolute -bottom-[5px] right-6 h-2.5 w-2.5 rotate-45 rounded-[2px] bg-white" />
      </div>
    </div>
  )
}

type SortKey = 'newest' | 'price_asc' | 'price_desc'

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: '最新添加' },
  { value: 'price_asc', label: '价格：从低到高' },
  { value: 'price_desc', label: '价格：从高到低' },
]

function buildOptions(preset: string[], garments: Garment[], key: 'categories' | 'seasons'): string[] {
  const used = new Set<string>()
  for (const g of garments) for (const v of g[key]) used.add(v)
  const ordered = preset.filter((v) => used.has(v))
  const extras = [...used].filter((v) => !preset.includes(v))
  return [...ordered, ...extras]
}

function GarmentCard({
  garment,
  selected,
  onSelect,
}: {
  garment: Garment
  selected: boolean
  onSelect: () => void
}) {
  const cover = garment.images[0]
  const off = garment.status !== 'on_sale'
  const soldOut = isSoldOut(garment.status)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={garment.name}
      aria-pressed={selected}
      className={clsx(
        'group relative block w-full overflow-hidden rounded-3xl bg-pink-100 text-left outline-none transition duration-200 focus-visible:ring-4 focus-visible:ring-pink-300',
        selected && 'ring-4 ring-pink-300 ring-offset-2 ring-offset-pink-50',
      )}
      style={{ aspectRatio: cover ? `${cover.width} / ${cover.height}` : '3 / 4' }}
    >
      {cover ? (
        <LoadingImage
          src={mediaUrl(cover.id, true)}
          alt={garment.name}
          loading="lazy"
          spinnerClassName="h-6 w-6"
          className="h-full w-full object-cover"
          loadedClassName={off ? 'opacity-55 grayscale' : 'opacity-100 group-hover:scale-[1.02]'}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-sm text-pink-300">暂无图片</div>
      )}
      {off && !soldOut && (
        <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-zinc-500">
          {statusLabel(garment.status, true)}
        </span>
      )}
      {soldOut && (
        <>
          <div className="pointer-events-none absolute inset-0 bg-white/50" />
          <img
            src={SOLD_OUT_WATERMARK_URL}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute inset-0 m-auto h-auto w-[44%] select-none object-contain"
          />
        </>
      )}
    </button>
  )
}

function HomeSkeleton() {
  // 固定与常见商品封面一致的竖图比例，减少数据加载完成后的布局跳动
  return (
    <div className="mt-2 columns-2 gap-4 md:mt-3 md:columns-3 xl:columns-4 2xl:columns-5">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="mb-4 aspect-[3/4] break-inside-avoid rounded-3xl bg-pink-100" />
      ))}
    </div>
  )
}

/** 移动端衣物详情底部弹层：支持下拉手势关闭 */
function MobileDetailSheet({ garment, onClose }: { garment: Garment; onClose: () => void }) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startY: number; dy: number; active: boolean } | null>(null)

  const onTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    const el = sheetRef.current
    if (!el || el.scrollTop > 0) return
    dragRef.current = { startY: e.touches[0].clientY, dy: 0, active: false }
  }

  const onTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    const d = dragRef.current
    const el = sheetRef.current
    if (!d || !el) return
    const dy = e.touches[0].clientY - d.startY
    if (dy <= 0) {
      if (d.active) {
        d.active = false
        d.dy = 0
        el.style.transition = 'transform 0.18s ease-out'
        el.style.transform = ''
      }
      return
    }
    if (!d.active && dy < 8) return
    d.active = true
    d.dy = dy
    el.style.transition = 'none'
    el.style.transform = `translateY(${dy}px)`
  }

  const finishTouch = () => {
    const d = dragRef.current
    const el = sheetRef.current
    dragRef.current = null
    if (!d || !el) return
    if (d.active && d.dy > 90) {
      onClose()
      return
    }
    if (d.active) {
      el.style.transition = 'transform 0.18s ease-out'
      el.style.transform = ''
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true" aria-label={garment.name}>
      <button
        type="button"
        aria-label="关闭详情"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-zinc-900/20"
      />
      <div
        ref={sheetRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={finishTouch}
        onTouchCancel={finishTouch}
        className="animate-sheet-up relative max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-2 pb-8"
      >
        <GarmentDetail garment={garment} onClose={onClose} />
      </div>
    </div>
  )
}

export default function HomePage() {
  const [session, setSession] = useState<PublicSession | null>(null)
  const [siteKey, setSiteKey] = useState<string | null>(null)
  const [site, setSite] = useState<PublicSite | null>(null)
  const [loadError, setLoadError] = useState('')
  const [selCats, setSelCats] = useState<string[]>([])
  const [selSeasons, setSelSeasons] = useState<string[]>([])
  const [sort, setSort] = useState<SortKey>('newest')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [show360, setShow360] = useState(true)
  const [figControlsVisible, setFigControlsVisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FIG_CONTROLS_KEY) !== '0'
    } catch {
      return true
    }
  })
  const setFigControlsVisiblePersist = useCallback((visible: boolean) => {
    setFigControlsVisible(visible)
    try {
      localStorage.setItem(FIG_CONTROLS_KEY, visible ? '1' : '0')
    } catch {
      /* 隐私模式等场景写入失败时忽略 */
    }
  }, [])
  const { toast, showToast } = useToast()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const isMdUp = useMediaQuery('(min-width: 768px)')

  const chatMessages = useMemo(
    () => (site?.settings.messages ?? []).filter((m) => m.enabled && m.text.trim()).map((m) => m.text),
    [site],
  )

  const onSelectGarment = useCallback(
    (garment: Garment) => {
      if (isSoldOut(garment.status)) {
        showToast('这件已经卖掉了～')
        return
      }
      setSelectedId(garment.id)
    },
    [showToast],
  )

  const loadSite = useCallback(async () => {
    setLoadError('')
    try {
      const data = await apiGet<PublicSite>('/api/public/site')
      setSite(data)
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setSession({ verified: false, turnstileSiteKey: siteKey })
      } else {
        setLoadError(e instanceof Error ? e.message : '加载失败，请稍后重试')
      }
    }
  }, [siteKey])

  useEffect(() => {
    apiGet<PublicSession>('/api/public/session')
      .then((s) => {
        setSession(s)
        setSiteKey(s.turnstileSiteKey)
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : '加载失败，请稍后重试'))
  }, [])

  useEffect(() => {
    if (session?.verified) void loadSite()
  }, [session?.verified, loadSite])

  const categories = useMemo(
    () => buildOptions(site?.settings.presets.categories ?? [], site?.garments ?? [], 'categories'),
    [site],
  )
  const seasons = useMemo(
    () => buildOptions(site?.settings.presets.seasons ?? [], site?.garments ?? [], 'seasons'),
    [site],
  )

  const list = useMemo(() => {
    let arr = site?.garments ?? []
    if (selCats.length > 0) arr = arr.filter((g) => g.categories.some((c) => selCats.includes(c)))
    if (selSeasons.length > 0) arr = arr.filter((g) => g.seasons.some((s) => selSeasons.includes(s)))
    const sorted = [...arr]
    if (sort === 'price_asc') sorted.sort((a, b) => (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY))
    if (sort === 'price_desc') sorted.sort((a, b) => (b.price ?? Number.NEGATIVE_INFINITY) - (a.price ?? Number.NEGATIVE_INFINITY))
    return sorted
  }, [site, selCats, selSeasons, sort])

  // 当前查看的衣服被筛掉时收起面板
  useEffect(() => {
    if (selectedId != null && site && !list.some((g) => g.id === selectedId)) setSelectedId(null)
  }, [list, selectedId, site])

  const sheetOpen = !isDesktop && selectedId != null

  // 移动端抽屉打开时锁定背景滚动（fixed 方案兼容 iOS），关闭后恢复滚动位置
  useEffect(() => {
    if (!sheetOpen) return undefined
    const scrollY = window.scrollY
    const { style } = document.body
    const prev = { position: style.position, top: style.top, left: style.left, right: style.right, width: style.width }
    style.position = 'fixed'
    style.top = `-${scrollY}px`
    style.left = '0'
    style.right = '0'
    style.width = '100%'
    return () => {
      style.position = prev.position
      style.top = prev.top
      style.left = prev.left
      style.right = prev.right
      style.width = prev.width
      window.scrollTo(0, scrollY)
    }
  }, [sheetOpen])

  // 移动端抽屉支持系统返回键 / Esc 关闭
  useEffect(() => {
    if (!sheetOpen) return undefined
    const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    window.history.pushState({ ...(window.history.state as object | null), __tinaSheet: token }, '')
    const onPop = () => setSelectedId(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
      // 非返回键关闭时回退掉自己压入的历史记录；延迟执行以避开 StrictMode 的重复挂载
      window.setTimeout(() => {
        const st = window.history.state as { __tinaSheet?: string } | null
        if (st?.__tinaSheet === token) window.history.back()
      }, 0)
    }
  }, [sheetOpen])

  const selected = useMemo(() => list.find((g) => g.id === selectedId) ?? null, [list, selectedId])

  const hasFilter = selCats.length > 0 || selSeasons.length > 0
  const clearFilters = () => {
    setSelCats([])
    setSelSeasons([])
  }

  if (session && !session.verified) {
    if (session.turnstileSiteKey) {
      return (
        <TurnstileGate
          siteKey={session.turnstileSiteKey}
          onVerified={() => setSession({ verified: true, turnstileSiteKey: session.turnstileSiteKey })}
        />
      )
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-pink-50 px-4 text-center text-sm text-zinc-500">
        人机验证暂不可用，请稍后刷新重试
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-pink-50">
      <div className="mx-auto max-w-[1600px] px-4 pb-24 md:px-8">
        <header className="sticky top-0 z-30 -mx-4 flex flex-wrap items-center gap-x-2 gap-y-3 bg-pink-50 px-4 pb-3 pt-6 md:-mx-8 md:gap-x-3 md:px-8 md:pt-9">
          {isMdUp && (
            <h1 className="mr-1 font-sans text-[24px] leading-none tracking-wide text-zinc-900 md:mr-2">
              Tina's <span className="text-pink-400">衣橱</span>
            </h1>
          )}
          {site && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {isMdUp ? (
                  <>
                    {categories.length > 0 && (
                      <Dropdown
                        ariaLabel="分类"
                        allLabel="全部分类"
                        options={categories.map((c) => ({ value: c, label: c }))}
                        value={selCats}
                        onChange={setSelCats}
                        multiple
                      />
                    )}
                    {seasons.length > 0 && (
                      <Dropdown
                        ariaLabel="季节"
                        allLabel="全部季节"
                        options={seasons.map((s) => ({ value: s, label: s }))}
                        value={selSeasons}
                        onChange={setSelSeasons}
                        multiple
                      />
                    )}
                    <Dropdown
                      ariaLabel="排序方式"
                      allLabel="最新添加"
                      options={SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                      value={[sort]}
                      onChange={(next) => setSort((next[0] as SortKey) ?? 'newest')}
                    />
                    {hasFilter && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="flex w-fit items-center gap-1 px-1 text-sm text-pink-500 hover:text-pink-600"
                      >
                        <X className="h-3.5 w-3.5" />
                        清空筛选
                      </button>
                    )}
                  </>
                ) : (
                  <FilterMenu
                    heading={
                      <>
                        Tina's <span className="text-pink-400">衣橱</span>
                      </>
                    }
                    categories={categories.map((c) => ({ value: c, label: c }))}
                    seasons={seasons.map((s) => ({ value: s, label: s }))}
                    selCats={selCats}
                    selSeasons={selSeasons}
                    sort={sort}
                    sortOptions={SORT_OPTIONS}
                    onCatsChange={setSelCats}
                    onSeasonsChange={setSelSeasons}
                    onSortChange={(next) => setSort((next as SortKey) ?? 'newest')}
                    onClear={clearFilters}
                  />
                )}
              </div>
              <div className="ml-auto flex items-center gap-3 md:gap-4">
                <p className="text-sm text-zinc-400">共 {list.length} 件</p>
                <Link
                  to="/about"
                  className="flex h-8 items-center rounded-full bg-white/80 px-4 text-sm text-zinc-700 transition hover:bg-white"
                >
                  关于
                </Link>
                <a
                  href={XIAOHONGSHU_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="去小红书买"
                  title="去小红书买"
                  className="flex h-8 w-fit items-center rounded-full bg-[#ff2442] px-2.5 text-white transition hover:bg-[#e01f3b]"
                >
                  <XiaohongshuIcon className="h-6 w-auto" />
                </a>
              </div>
            </>
          )}
        </header>

        {loadError && (
          <div className="mt-10 rounded-3xl bg-white p-8 text-center">
            <p className="text-sm text-zinc-500">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadSite()}
              className="mt-4 rounded-full bg-pink-400 px-5 py-2 text-sm text-white hover:bg-pink-500"
            >
              重新加载
            </button>
          </div>
        )}

        {!loadError && !site && <HomeSkeleton />}

        {!loadError && site && (
          <>
            <div className="mt-2 flex items-start gap-6 md:mt-3">
              <div className="min-w-0 flex-1">
                {list.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-3xl bg-white/70 py-24 text-center">
                    <p className="text-sm text-zinc-400">{site.garments.length === 0 ? '衣橱还是空的，敬请期待' : '没有符合条件的衣服'}</p>
                    {hasFilter && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="mt-4 rounded-full bg-pink-400 px-5 py-2 text-sm text-white hover:bg-pink-500"
                      >
                        清空筛选
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
                    {list.map((g) => (
                      <div key={g.id} className="mb-4 break-inside-avoid">
                        <GarmentCard garment={g} selected={selectedId === g.id} onSelect={() => onSelectGarment(g)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {isDesktop && selected && (
                <aside className="sticky top-6 max-h-[calc(100vh-3rem)] w-[390px] shrink-0 overflow-y-auto rounded-3xl bg-white p-2 xl:w-[410px]">
                  <GarmentDetail garment={selected} onClose={() => setSelectedId(null)} />
                </aside>
              )}
            </div>
          </>
        )}
      </div>

      {/* 右下角 360° 预览 */}
      <div className="fixed bottom-4 right-4 z-40">
        {show360 ? (
          <div className="group/card relative w-[140px] sm:w-[176px] md:w-[208px]">
            <TinaSpeechBubble messages={chatMessages} />
            <button
              type="button"
              onClick={() => setShow360(false)}
              aria-label="收起 360° 预览"
              title="收起"
              className={clsx(
                'absolute right-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-white/70 text-zinc-500 shadow-sm backdrop-blur-md transition hover:bg-white hover:text-pink-500',
                figControlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0',
              )}
            >
              <ChevronDown className="h-4 w-4" />
            </button>
            <Character360Viewer
              baseUrl={TINA_360_BASE_URL}
              frameCount={TINA_360_FRAME_COUNT}
              initialFrame={0}
              dragPixelsPerFrame={6}
              autoRotate
              controlsVisible={figControlsVisible}
              onControlsVisibleChange={setFigControlsVisiblePersist}
              alt="Tina Q 版人物"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShow360(true)}
            aria-label="展开 360° 预览"
            title="展开 360° 预览"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/70 text-zinc-500 shadow-sm backdrop-blur-md transition hover:bg-white hover:text-pink-500"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
        )}
      </div>

      {!isDesktop && selected && site && (
        <MobileDetailSheet garment={selected} onClose={() => setSelectedId(null)} />
      )}
      <ToastView toast={toast} />
    </div>
  )
}
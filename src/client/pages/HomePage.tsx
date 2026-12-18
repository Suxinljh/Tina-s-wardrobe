import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, apiGet, mediaUrl } from '../lib/api'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { Garment, PublicSession, PublicSite } from '../../shared/types'
import { statusLabel } from '../../shared/types'
import { GarmentDetail } from '../components/public/GarmentDetail'
import { TurnstileGate } from '../components/public/TurnstileGate'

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
        <img
          src={mediaUrl(cover.id, true)}
          alt={garment.name}
          loading="lazy"
          draggable={false}
          className={clsx(
            'h-full w-full object-cover transition duration-300',
            off ? 'opacity-55 grayscale' : 'group-hover:scale-[1.02]',
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-sm text-pink-300">暂无图片</div>
      )}
      {off && (
        <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-zinc-500">
          {statusLabel(garment.status, true)}
        </span>
      )}
    </button>
  )
}

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string
  options: string[]
  selected: string[]
  onToggle: (opt: string) => void
}) {
  if (options.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs text-zinc-400">{label}</span>
      {options.map((opt) => {
        const active = selected.includes(opt)
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onToggle(opt)}
            aria-pressed={active}
            className={clsx(
              'rounded-full px-3.5 py-1.5 text-sm transition',
              active ? 'bg-pink-400 text-white' : 'bg-white text-zinc-600 hover:bg-pink-100',
            )}
          >
            {opt}
          </button>
        )
      })}
    </div>
  )
}

function HomeSkeleton() {
  const heights = ['aspect-[3/4]', 'aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-[4/5]', 'aspect-[5/6]', 'aspect-square', 'aspect-[3/4]']
  return (
    <div className="mt-8 columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
      {heights.map((h, i) => (
        <div key={i} className={clsx('mb-4 break-inside-avoid rounded-3xl bg-pink-100', h)} />
      ))}
    </div>
  )
}

export default function HomePage() {
  const [session, setSession] = useState<PublicSession | null>(null)
  const [siteKey, setSiteKey] = useState<string | null>(null)
  const [site, setSite] = useState<PublicSite | null>(null)
  const [loadError, setLoadError] = useState('')
  const [selCat, setSelCat] = useState('')
  const [selSeasons, setSelSeasons] = useState<string[]>([])
  const [sort, setSort] = useState<SortKey>('newest')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const isDesktop = useMediaQuery('(min-width: 1024px)')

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
    if (selCat) arr = arr.filter((g) => g.categories.includes(selCat))
    if (selSeasons.length > 0) arr = arr.filter((g) => g.seasons.some((s) => selSeasons.includes(s)))
    const sorted = [...arr]
    if (sort === 'price_asc') sorted.sort((a, b) => (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY))
    if (sort === 'price_desc') sorted.sort((a, b) => (b.price ?? Number.NEGATIVE_INFINITY) - (a.price ?? Number.NEGATIVE_INFINITY))
    return sorted
  }, [site, selCat, selSeasons, sort])

  // 当前查看的衣服被筛掉时收起面板
  useEffect(() => {
    if (selectedId != null && site && !list.some((g) => g.id === selectedId)) setSelectedId(null)
  }, [list, selectedId, site])

  // 移动端抽屉打开时锁定背景滚动
  useEffect(() => {
    if (!isDesktop && selectedId != null) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prev
      }
    }
    return undefined
  }, [isDesktop, selectedId])

  const selected = useMemo(() => list.find((g) => g.id === selectedId) ?? null, [list, selectedId])

  const toggle = (arr: string[], set: (v: string[]) => void, value: string) => {
    set(arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value])
  }
  const hasFilter = selCat !== '' || selSeasons.length > 0
  const clearFilters = () => {
    setSelCat('')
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
      <div className="mx-auto max-w-[1600px] px-4 pb-24 pt-8 md:px-8 md:pt-12">
        <header className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-sans text-3xl tracking-wide text-zinc-900 md:text-[40px]">
              Tina's <span className="text-pink-400">衣橱</span>
            </h1>
          </div>
          {site && <p className="pb-1 text-sm text-zinc-400">共 {site.garments.length} 件</p>}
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
            <div className="mt-6 flex flex-col gap-3 md:mt-8 md:flex-row md:items-start md:justify-between md:gap-6">
              <div className="flex flex-1 flex-col gap-2.5">
                {categories.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="mr-1 text-xs text-zinc-400">分类</span>
                    <div className="relative">
                      <select
                        value={selCat}
                        onChange={(e) => setSelCat(e.target.value)}
                        aria-label="分类"
                        className="appearance-none rounded-full bg-white py-1.5 pl-3.5 pr-8 text-sm text-zinc-600 outline-none transition focus-visible:ring-2 focus-visible:ring-pink-300"
                      >
                        <option value="">全部</option>
                        {categories.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    </div>
                  </div>
                )}
                <ChipGroup
                  label="季节"
                  options={seasons}
                  selected={selSeasons}
                  onToggle={(opt) => toggle(selSeasons, setSelSeasons, opt)}
                />
                {hasFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="flex w-fit items-center gap-1 text-sm text-pink-500 hover:text-pink-600"
                  >
                    <X className="h-3.5 w-3.5" />
                    清空筛选
                  </button>
                )}
              </div>
              <div className="relative shrink-0">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  aria-label="排序方式"
                  className="w-full appearance-none rounded-full bg-white py-2 pl-4 pr-9 text-sm text-zinc-700 outline-none focus-visible:ring-2 focus-visible:ring-pink-300 md:w-auto"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              </div>
            </div>

            <div className="mt-5 flex items-start gap-6 md:mt-6">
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
                        <GarmentCard garment={g} selected={selectedId === g.id} onSelect={() => setSelectedId(g.id)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {isDesktop && selected && (
                <aside className="sticky top-6 max-h-[calc(100vh-3rem)] w-[390px] shrink-0 overflow-y-auto rounded-3xl bg-white p-4 xl:w-[410px]">
                  <GarmentDetail garment={selected} settings={site.settings} onClose={() => setSelectedId(null)} />
                </aside>
              )}
            </div>
          </>
        )}
      </div>

      {!isDesktop && selected && site && (
        <div className="fixed inset-0 z-50 flex items-end">
          <button
            type="button"
            aria-label="关闭详情"
            onClick={() => setSelectedId(null)}
            className="animate-fade-in absolute inset-0 bg-zinc-900/20"
          />
          <div className="animate-sheet-up relative max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 pb-8">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-pink-200" />
            <GarmentDetail garment={selected} settings={site.settings} onClose={() => setSelectedId(null)} />
          </div>
        </div>
      )}
    </div>
  )
}
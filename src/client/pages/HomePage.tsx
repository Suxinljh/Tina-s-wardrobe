import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, apiGet, mediaUrl } from '../lib/api'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { Garment, PublicSession, PublicSite } from '../../shared/types'
import { isSoldOut, statusLabel, SOLD_OUT_WATERMARK_URL } from '../../shared/types'
import { Character360Viewer } from '../components/public/Character360Viewer'
import { Dropdown } from '../components/public/Dropdown'
import { FilterMenu } from '../components/public/FilterMenu'
import { GarmentDetail } from '../components/public/GarmentDetail'
import { TurnstileGate } from '../components/public/TurnstileGate'
import { ToastView, useToast } from '../components/ui/Toast'

const TINA_360_BASE_URL = '/media/tina/360-v1'
const TINA_360_FRAME_COUNT = 120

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

function XiaohongshuIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" fill="currentColor" aria-hidden="true">
      <path d="M95.83746 426.890159H25.742222c6.095238 91.550476-16.253968 160.954921-16.253968 160.95492l37.587302 68.957461c49.777778-21.333333 48.761905-229.912381 48.761904-229.912381zM323.433651 426.890159h-70.135873s-1.015873 208.579048 48.802539 229.912381l37.587302-68.957461s-22.349206-69.404444-16.253968-160.95492zM140.048254 636.647619h-44.210794c0 51.728254 43.68254 56.279365 43.68254 56.279365h22.349206c44.860952 0 46.730159-51.36254 46.730159-51.36254v-306.265396h-68.551111v301.348571zM375.893333 489.955556h45.673651l-34.824127 71.233015s-20.31746 40.025397 12.190476 41.36635h75.865397l30.313651-55.100953h-37.871746c-4.835556 0-7.964444-5.12-5.770159-9.427301l56.685714-111.136508h-65.706666l-3.900953 7.964444h-4.347936c-4.835556 0-7.964444-5.12-5.770159-9.427301l47.217778-90.128254h-65.706667l-56.23873 113.290158s-20.31746 40.025397 12.190476 41.36635zM385.889524 624.782222s-8.370794 0.772063-13.978413-4.835555l-34.011428 65.625396s5.566984 7.639365 17.026031 7.639366h84.317461l36.043174-68.429207h-89.396825z" />
      <path d="M640.75581 426.890159h43.312761v-69.892064h-155.103492v69.892064h44.048254v200.086349h-65.015873l-32.711111 65.950476h231.172064v-65.950476h-65.702603z" />
      <path d="M840.553651 425.142857h24.096508a10.40254 10.40254 0 0 1 10.402539 10.443175v42.829206h-34.499047v-53.272381z m110.896762 53.272381h-7.964445v-45.186032c0-42.300952-34.255238-76.596825-76.515555-76.596825h-26.412699v-21.333333h-67.047619v21.333333h-42.097778v68.510476h42.097778v53.272381h-67.047619v68.510476h67.047619v146.00127h67.047619v-146.00127h92.281905a16.457143 16.457143 0 0 1 16.416508 16.457143v71.964445h-63.959365c0 31.817143 25.76254 57.579683 57.539048 57.579682h17.310476c31.776508 0 57.539048-25.76254 57.539047-57.579682v-90.615873c-0.004063-36.612063-29.663492-66.31619-66.23492-66.316191z" />
      <path d="M1016.665397 390.23746c0-18.326349-14.872381-33.239365-33.19873-33.239365s-33.19873 14.913016-33.19873 33.239365v33.239365h33.19873c18.326349 0 33.19873-14.872381 33.19873-33.239365z" />
    </svg>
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
  const [selCats, setSelCats] = useState<string[]>([])
  const [selSeasons, setSelSeasons] = useState<string[]>([])
  const [sort, setSort] = useState<SortKey>('newest')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [show360, setShow360] = useState(true)
  const [figControlsVisible, setFigControlsVisible] = useState(true)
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
          <h1 className="mr-1 font-sans text-[24px] leading-none tracking-wide text-zinc-900 md:mr-2">
            Tina's <span className="text-pink-400">衣橱</span>
          </h1>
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
                <a
                  href="https://www.xiaohongshu.com/user/profile/5b94cb75186904000124051b"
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
              onControlsVisibleChange={setFigControlsVisible}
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
        <div className="fixed inset-0 z-50 flex items-end">
          <button
            type="button"
            aria-label="关闭详情"
            onClick={() => setSelectedId(null)}
            className="animate-fade-in absolute inset-0 bg-zinc-900/20"
          />
          <div className="animate-sheet-up relative max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white p-2 pb-8">
            <GarmentDetail garment={selected} onClose={() => setSelectedId(null)} />
          </div>
        </div>
      )}
      <ToastView toast={toast} />
    </div>
  )
}
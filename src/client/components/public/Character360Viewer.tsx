import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import clsx from 'clsx'
import { AlertCircle, Info, Loader2, Pause, Play } from 'lucide-react'

export interface Character360ViewerProps {
  /** 图片资源基础 URL，例如 /media/tina/360-v1 */
  baseUrl: string
  /** 总帧数 */
  frameCount: number
  /** 初始帧（默认 0） */
  initialFrame?: number
  /** 每拖动多少像素切换一帧（默认 4） */
  dragPixelsPerFrame?: number
  /** 是否自动旋转（默认 false） */
  autoRotate?: boolean
  /** 是否显示悬浮按钮（不传则组件内部管理，单击人物可切换显示/隐藏） */
  controlsVisible?: boolean
  /** 悬浮按钮显隐变化回调 */
  onControlsVisibleChange?: (visible: boolean) => void
  /** 自动旋转帧率，每秒切换的帧数（默认 12） */
  autoRotateFps?: number
  /** 无障碍描述 */
  alt?: string
  className?: string
}

const PRELOAD_RADIUS = 6
const MAX_CONCURRENT_LOADS = 4
/** 预加载解码后图片的内存上限（LRU），避免长期占用过多内存 */
const MAX_CACHED_IMAGES = 24
const MAX_LOAD_ATTEMPTS = 3
const RETRY_DELAY_MS = 350
const BG_BATCH_SIZE = 6
const BG_INTERVAL_MS = 160
/** 惯性每 16ms 的速度衰减系数 */
const INERTIA_FRICTION = 0.92
/** 惯性小于该速度（帧/ms）时停止 */
const MIN_INERTIA_VELOCITY = 0.003
/** 松手速度超过该值（帧/ms）才触发惯性 */
const START_INERTIA_VELOCITY = 0.008
const MAX_INERTIA_VELOCITY = 0.15
const VELOCITY_SMOOTH = 0.25

/** 是否处于省流量 / 弱网环境：降低预加载范围，且不做全量后台预加载 */
function isDataSaver(): boolean {
  if (typeof navigator === 'undefined') return false
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (!conn) return false
  return Boolean(conn.saveData) || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'
}

function preloadRadius(): number {
  return isDataSaver() ? 2 : PRELOAD_RADIUS
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function frameName(index: number): string {
  return `frame-${String(index).padStart(3, '0')}.webp`
}

type Status = 'loading' | 'ready' | 'error'

export function Character360Viewer({
  baseUrl,
  frameCount: frameCountProp,
  initialFrame = 0,
  dragPixelsPerFrame: dragPixelsPerFrameProp = 4,
  autoRotate = false,
  autoRotateFps = 12,
  controlsVisible,
  onControlsVisibleChange,
  alt = '360° 旋转人物',
  className,
}: Character360ViewerProps) {
  const frameCount = Math.max(1, Math.floor(frameCountProp))
  const dragPixelsPerFrame = Math.max(0.5, dragPixelsPerFrameProp)
  const startFrame = mod(Math.floor(initialFrame), frameCount)

  const containerRef = useRef<HTMLDivElement>(null)

  // 配置统一放 ref，异步回调里始终读取最新值
  const cfgRef = useRef({ baseUrl, frameCount, dragPixelsPerFrame, autoRotateFps })
  cfgRef.current = { baseUrl, frameCount, dragPixelsPerFrame, autoRotateFps }

  // 加载代际：资源地址/帧数变化时递增，丢弃过期回调
  const genRef = useRef(0)
  const loadedRef = useRef<Set<number>>(new Set())
  const loadingRef = useRef<Set<number>>(new Set())
  const failedRef = useRef<Map<number, number>>(new Map())
  const queueRef = useRef<number[]>([])
  const activeRef = useRef(0)
  const imageCacheRef = useRef<Map<number, HTMLImageElement>>(new Map())
  const bgCursorRef = useRef(0)

  // 交互状态
  const positionRef = useRef(startFrame) // 连续浮点帧位置，支持无限圈旋转
  const lastTargetRef = useRef(mod(Math.round(startFrame), frameCount))
  const dragRef = useRef<{ pointerId: number; lastX: number; lastT: number; velocity: number } | null>(null)
  const draggingRef = useRef(false)
  const downInfoRef = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null)
  const lastTapRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const singleTapTimerRef = useRef<number | null>(null)
  const controlsShownRef = useRef(true)
  const momentumRafRef = useRef<number | null>(null)
  const displayRafRef = useRef<number | null>(null)

  // 双缓冲图层：始终保留旧帧可见，等新帧在隐藏层解码完成后再切换
  const layerARef = useRef<HTMLImageElement>(null)
  const layerBRef = useRef<HTMLImageElement>(null)
  const activeLayerRef = useRef<0 | 1>(0)
  const layerFrameRef = useRef<[number | null, number | null]>([null, null])
  const shownFrameRef = useRef<number | null>(null)
  const swapSeqRef = useRef(0)
  const pendingSwapFrameRef = useRef<number | null>(null)

  const [status, setStatus] = useState<Status>('loading')
  const [displayedFrame, setDisplayedFrame] = useState<number | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [autoPlay, setAutoPlay] = useState(autoRotate)
  const [internalControlsVisible, setInternalControlsVisible] = useState(true)
  const controlsShown = controlsVisible ?? internalControlsVisible
  controlsShownRef.current = controlsShown

  const setControlsShown = (visible: boolean) => {
    if (controlsVisible === undefined) setInternalControlsVisible(visible)
    onControlsVisibleChange?.(visible)
  }

  // 卸载时清理单击延迟定时器
  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current != null) window.clearTimeout(singleTapTimerRef.current)
    }
  }, [])

  // ---------- 加载器（全部通过 ref 访问状态，避免闭包过期） ----------

  const frameUrl = (index: number) => `${cfgRef.current.baseUrl.replace(/\/+$/, '')}/${frameName(index)}`

  const currentTarget = () => mod(Math.round(positionRef.current), cfgRef.current.frameCount)

  const findNearestLoaded = (target: number): number | null => {
    const count = cfgRef.current.frameCount
    const loaded = loadedRef.current
    if (loaded.has(target)) return target
    for (let d = 1; d <= Math.floor(count / 2); d++) {
      const prev = mod(target - d, count)
      if (loaded.has(prev)) return prev
      const next = mod(target + d, count)
      if (loaded.has(next)) return next
    }
    return null
  }

  const layerAt = (idx: 0 | 1) => (idx === 0 ? layerARef.current : layerBRef.current)

  /** 双缓冲切换：隐藏层加载并解码新帧后才切换可见层，旧帧在此之前保持显示 */
  const showFrame = (frame: number) => {
    if (shownFrameRef.current === frame) {
      // 目标回到当前显示帧：取消尚未完成的旧切换
      if (pendingSwapFrameRef.current !== null) {
        swapSeqRef.current += 1
        pendingSwapFrameRef.current = null
      }
      return
    }
    if (pendingSwapFrameRef.current === frame) return

    const gen = genRef.current
    const hidden = (1 - activeLayerRef.current) as 0 | 1
    const img = layerAt(hidden)
    if (!img) return

    const token = ++swapSeqRef.current
    pendingSwapFrameRef.current = frame

    const commit = () => {
      if (gen !== genRef.current || token !== swapSeqRef.current) return
      pendingSwapFrameRef.current = null
      const prevIdx = activeLayerRef.current
      const prev = layerAt(prevIdx)
      activeLayerRef.current = hidden
      img.style.opacity = '1'
      img.dataset.active = 'true'
      if (prev && prev !== img) {
        prev.style.opacity = '0'
        delete prev.dataset.active
      }
      shownFrameRef.current = frame
      setDisplayedFrame(frame)
      setStatus((st) => (st === 'loading' ? 'ready' : st))
      // 切换期间目标可能又变了：立即追赶最新目标
      scheduleSync()
    }

    const fail = () => {
      if (gen !== genRef.current || token !== swapSeqRef.current) return
      pendingSwapFrameRef.current = null
      loadedRef.current.delete(frame)
      imageCacheRef.current.delete(frame)
      if (layerFrameRef.current[hidden] === frame) layerFrameRef.current[hidden] = null
      const attempts = (failedRef.current.get(frame) ?? 0) + 1
      failedRef.current.set(frame, attempts)
      if (frame === 0 && attempts >= MAX_LOAD_ATTEMPTS && shownFrameRef.current == null) {
        setStatus('error')
        return
      }
      if (attempts < MAX_LOAD_ATTEMPTS) {
        enqueuePriority([frame])
        pump()
      }
      // 当前帧不可用：回退到最近的已加载帧；完全没有可显示帧时回到加载态
      const nearest = findNearestLoaded(currentTarget())
      if (nearest != null && nearest !== shownFrameRef.current) {
        window.setTimeout(() => {
          if (gen === genRef.current) showFrame(nearest)
        }, 0)
      } else if (shownFrameRef.current == null && loadedRef.current.size === 0) {
        setStatus('loading')
      }
    }

    if (layerFrameRef.current[hidden] !== frame) {
      layerFrameRef.current[hidden] = frame
      img.src = frameUrl(frame)
    }
    const onReady = () => {
      if (gen !== genRef.current || token !== swapSeqRef.current) return
      commit()
    }
    if (typeof img.decode === 'function') {
      img.decode().then(onReady, () => {
        // decode 被新的 src 覆盖时会 reject，只有仍是当前任务时才按加载失败处理
        if (gen === genRef.current && token === swapSeqRef.current) fail()
      })
    } else if (img.complete && img.naturalWidth > 0) {
      onReady()
    } else {
      img.onload = onReady
      img.onerror = fail
    }
  }

  const syncDisplay = () => {
    const nearest = findNearestLoaded(currentTarget())
    if (nearest == null) return
    showFrame(nearest)
  }

  const cacheImage = (index: number, img: HTMLImageElement) => {
    const cache = imageCacheRef.current
    cache.delete(index)
    cache.set(index, img)
    while (cache.size > MAX_CACHED_IMAGES) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) break
      cache.delete(oldest)
    }
  }

  const priorityFrames = (target: number, radius: number): number[] => {
    const count = cfgRef.current.frameCount
    const list: number[] = [target]
    for (let d = 1; d <= radius; d++) {
      list.push(mod(target + d, count), mod(target - d, count))
    }
    return list
  }

  const enqueuePriority = (frames: number[]) => {
    const count = cfgRef.current.frameCount
    const skip = new Set<number>([...queueRef.current, ...loadingRef.current, ...loadedRef.current])
    const add: number[] = []
    for (const f of frames) {
      const n = mod(f, count)
      if (skip.has(n)) continue
      skip.add(n)
      add.push(n)
    }
    if (add.length > 0) queueRef.current = [...add, ...queueRef.current]
  }

  const pump = () => {
    while (activeRef.current < MAX_CONCURRENT_LOADS && queueRef.current.length > 0) {
      const index = queueRef.current.shift()!
      if (loadedRef.current.has(index) || loadingRef.current.has(index)) continue
      if ((failedRef.current.get(index) ?? 0) >= MAX_LOAD_ATTEMPTS) continue

      const gen = genRef.current
      loadingRef.current.add(index)
      activeRef.current += 1
      const img = new Image()
      img.decoding = 'async'

      const settleSuccess = () => {
        if (gen !== genRef.current) return
        if (!loadingRef.current.has(index)) return
        loadingRef.current.delete(index)
        activeRef.current = Math.max(0, activeRef.current - 1)
        loadedRef.current.add(index)
        failedRef.current.delete(index)
        cacheImage(index, img)
        syncDisplay()
        pump()
      }

      img.onload = () => {
        if (gen !== genRef.current) return
        if (typeof img.decode === 'function') {
          img.decode().then(settleSuccess, settleSuccess)
        } else {
          settleSuccess()
        }
      }

      img.onerror = () => {
        if (gen !== genRef.current) return
        loadingRef.current.delete(index)
        activeRef.current = Math.max(0, activeRef.current - 1)
        const attempts = (failedRef.current.get(index) ?? 0) + 1
        failedRef.current.set(index, attempts)
        if (attempts >= MAX_LOAD_ATTEMPTS) {
          if (index === 0) setStatus('error')
        } else {
          window.setTimeout(
            () => {
              if (gen !== genRef.current) return
              if (loadedRef.current.has(index) || loadingRef.current.has(index) || queueRef.current.includes(index)) return
              const near = Math.abs(index - currentTarget()) <= preloadRadius() + 2
              if (index === 0 || near) queueRef.current.unshift(index)
              else queueRef.current.push(index)
              pump()
            },
            RETRY_DELAY_MS * attempts,
          )
        }
        pump()
      }

      img.src = frameUrl(index)
    }
  }

  const ensureNearby = (target: number) => {
    enqueuePriority(priorityFrames(target, preloadRadius()))
    pump()
  }

  /** 用 rAF 合并高频更新：只在目标帧变化时才刷新状态 */
  const scheduleSync = () => {
    if (displayRafRef.current != null) return
    displayRafRef.current = requestAnimationFrame(() => {
      displayRafRef.current = null
      const target = currentTarget()
      if (target !== lastTargetRef.current) {
        lastTargetRef.current = target
        ensureNearby(target)
      }
      syncDisplay()
    })
  }

  const stopMomentum = () => {
    if (momentumRafRef.current != null) {
      cancelAnimationFrame(momentumRafRef.current)
      momentumRafRef.current = null
    }
  }

  const startMomentum = (initialVelocity: number) => {
    stopMomentum()
    let last = performance.now()
    let velocity = clamp(initialVelocity, -MAX_INERTIA_VELOCITY, MAX_INERTIA_VELOCITY)
    const step = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - last))
      last = now
      positionRef.current += velocity * dt
      velocity *= Math.pow(INERTIA_FRICTION, dt / 16)
      scheduleSync()
      if (Math.abs(velocity) < MIN_INERTIA_VELOCITY) {
        momentumRafRef.current = null
        scheduleSync()
        return
      }
      momentumRafRef.current = requestAnimationFrame(step)
    }
    momentumRafRef.current = requestAnimationFrame(step)
  }

  // ---------- 初始化 / 资源变化时重置 ----------

  useEffect(() => {
    const gen = ++genRef.current

    loadedRef.current = new Set()
    loadingRef.current = new Set()
    failedRef.current = new Map()
    queueRef.current = []
    activeRef.current = 0
    imageCacheRef.current = new Map()
    bgCursorRef.current = 0
    dragRef.current = null
    draggingRef.current = false
    stopMomentum()
    if (displayRafRef.current != null) {
      cancelAnimationFrame(displayRafRef.current)
      displayRafRef.current = null
    }

    swapSeqRef.current += 1
    pendingSwapFrameRef.current = null
    shownFrameRef.current = null
    activeLayerRef.current = 0
    layerFrameRef.current = [null, null]
    for (const layer of [layerARef.current, layerBRef.current]) {
      if (!layer) continue
      layer.style.opacity = '0'
      delete layer.dataset.active
      layer.removeAttribute('src')
    }

    const count = Math.max(1, Math.floor(frameCountProp))
    const start = mod(Math.floor(initialFrame), count)
    positionRef.current = start
    lastTargetRef.current = mod(Math.round(start), count)

    setStatus('loading')
    setDisplayedFrame(null)
    setIsDragging(false)

    // 第 0 帧最先加载，确保人物尽快出现；同时优先加载当前目标附近
    enqueuePriority([0, ...priorityFrames(start, preloadRadius())])
    pump()

    return () => {
      if (genRef.current === gen) genRef.current += 1
      swapSeqRef.current += 1
      pendingSwapFrameRef.current = null
      if (displayRafRef.current != null) {
        cancelAnimationFrame(displayRafRef.current)
        displayRafRef.current = null
      }
      if (momentumRafRef.current != null) {
        cancelAnimationFrame(momentumRafRef.current)
        momentumRafRef.current = null
      }
      queueRef.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUrl, frameCountProp, initialFrame])

  // ---------- 后台分批预加载其余帧 ----------

  useEffect(() => {
    if (status !== 'ready') return
    // 省流量 / 弱网环境不做全量后台预加载，只在拖动时按需加载附近帧
    if (isDataSaver()) return
    const timer = window.setInterval(() => {
      // 页面不可见时不占用流量
      if (document.hidden) return
      // 拖动 / 惯性期间不抢占带宽，保证目标帧优先
      if (draggingRef.current || momentumRafRef.current != null) return
      const count = cfgRef.current.frameCount
      let added = 0
      let scanned = 0
      while (added < BG_BATCH_SIZE && scanned < count) {
        const idx = bgCursorRef.current % count
        bgCursorRef.current = (bgCursorRef.current + 1) % count
        scanned++
        if (loadedRef.current.has(idx) || loadingRef.current.has(idx) || queueRef.current.includes(idx)) continue
        if ((failedRef.current.get(idx) ?? 0) >= MAX_LOAD_ATTEMPTS) continue
        queueRef.current.push(idx)
        added++
      }
      if (added > 0) pump()
      if (loadedRef.current.size >= count) window.clearInterval(timer)
    }, BG_INTERVAL_MS)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  // ---------- 自动旋转 ----------

  useEffect(() => {
    if (!autoPlay || status !== 'ready') return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - last))
      last = now
      if (!draggingRef.current && momentumRafRef.current == null) {
        positionRef.current += (cfgRef.current.autoRotateFps * dt) / 1000
        scheduleSync()
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, status])

  // ---------- 交互 ----------

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (status === 'error') return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = containerRef.current
    if (!el) return
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* 某些环境不支持 pointer capture，忽略 */
    }
    stopMomentum()
    dragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastT: performance.now(),
      velocity: 0,
    }
    downInfoRef.current = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }
    draggingRef.current = true
    setIsDragging(true)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const info = downInfoRef.current
    if (info && !info.moved && (Math.abs(e.clientX - info.x) > 6 || Math.abs(e.clientY - info.y) > 6)) {
      info.moved = true
    }
    const now = performance.now()
    const dx = e.clientX - d.lastX
    const dt = Math.max(1, now - d.lastT)
    d.lastX = e.clientX
    d.lastT = now
    if (dx === 0) return
    const deltaFrames = dx / cfgRef.current.dragPixelsPerFrame
    positionRef.current += deltaFrames
    const instant = deltaFrames / dt
    d.velocity = d.velocity * (1 - VELOCITY_SMOOTH) + instant * VELOCITY_SMOOTH
    scheduleSync()
  }

  const endDrag = (pointerId: number, allowInertia: boolean, clientX?: number, clientY?: number) => {
    const d = dragRef.current
    if (!d || d.pointerId !== pointerId) return
    dragRef.current = null
    draggingRef.current = false
    setIsDragging(false)
    const info = downInfoRef.current
    downInfoRef.current = null
    const el = containerRef.current
    if (el?.hasPointerCapture(pointerId)) {
      try {
        el.releasePointerCapture(pointerId)
      } catch {
        /* ignore */
      }
    }
    const now = performance.now()
    // 未发生拖动且时长较短的抬起视为单击 / 双击
    const isTap = allowInertia && info != null && !info.moved && now - info.t < 500
    if (isTap) {
      handleTap(clientX ?? info.x, clientY ?? info.y)
      return
    }
    if (!allowInertia || status === 'error') return
    const idleMs = now - d.lastT
    const decayed = d.velocity * Math.exp(-idleMs / 90)
    if (Math.abs(decayed) >= START_INERTIA_VELOCITY) startMomentum(decayed)
  }

  const toggleAutoPlay = () => {
    if (status === 'error') return
    setAutoPlay((v) => !v)
  }

  const handleTap = (x: number, y: number) => {
    const now = performance.now()
    const last = lastTapRef.current
    if (last && now - last.t < 320 && Math.abs(x - last.x) < 32 && Math.abs(y - last.y) < 32) {
      // 双击：暂停 / 播放
      lastTapRef.current = null
      if (singleTapTimerRef.current != null) {
        window.clearTimeout(singleTapTimerRef.current)
        singleTapTimerRef.current = null
      }
      toggleAutoPlay()
      return
    }
    lastTapRef.current = { x, y, t: now }
    if (singleTapTimerRef.current != null) window.clearTimeout(singleTapTimerRef.current)
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null
      lastTapRef.current = null
      setControlsShown(!controlsShownRef.current)
    }, 280)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => endDrag(e.pointerId, true, e.clientX, e.clientY)
  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => endDrag(e.pointerId, false)
  const handleLostCapture = (e: ReactPointerEvent<HTMLDivElement>) => endDrag(e.pointerId, false)

  const stepBy = (delta: number) => {
    stopMomentum()
    positionRef.current = Math.round(positionRef.current) + delta
    scheduleSync()
  }

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      stepBy(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      stepBy(-1)
    }
  }

  const retry = () => {
    failedRef.current.clear()
    swapSeqRef.current += 1
    pendingSwapFrameRef.current = null
    shownFrameRef.current = null
    layerFrameRef.current = [null, null]
    for (const layer of [layerARef.current, layerBRef.current]) {
      if (!layer) continue
      layer.style.opacity = '0'
      delete layer.dataset.active
      layer.removeAttribute('src')
    }
    setStatus('loading')
    setDisplayedFrame(null)
    enqueuePriority([0, ...priorityFrames(currentTarget(), preloadRadius())])
    pump()
  }

  return (
    <div className={clsx('group/fig flex w-full flex-col items-center gap-3', className)}>
      <div
        ref={containerRef}
        tabIndex={0}
        role="img"
        aria-label={`${alt}，左右拖动旋转，方向键逐帧切换，单击显示或隐藏按钮，双击暂停或播放`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostCapture}
        onKeyDown={handleKeyDown}
        onDragStart={(e) => e.preventDefault()}
        className={clsx(
          'relative aspect-[800/1067] w-full max-w-[420px] touch-pan-y select-none rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-pink-200',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        <img
          ref={layerARef}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="sync"
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain"
          style={{ WebkitUserDrag: 'none' } as CSSProperties}
        />
        <img
          ref={layerBRef}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="sync"
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain"
          style={{ WebkitUserDrag: 'none' } as CSSProperties}
        />

        <div
          className={clsx(
            'absolute bottom-3 right-3 z-10 flex items-center gap-1.5 transition-opacity duration-200',
            controlsShown ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        >
          <div className="group/info relative">
            <button
              type="button"
              aria-label="操作提示"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/60 text-zinc-500 transition hover:bg-white/85 hover:text-pink-500"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
            <div
              role="tooltip"
              className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 w-max max-w-[240px] rounded-xl bg-zinc-800/90 px-3 py-1.5 text-xs leading-relaxed text-white opacity-0 transition-opacity duration-150 group-hover/info:opacity-100 group-focus-within/info:opacity-100"
            >
              按住左右拖动旋转，单击显示/隐藏按钮，双击暂停/播放
            </div>
          </div>

          <button
            type="button"
            aria-label="自动旋转"
            aria-pressed={autoPlay}
            disabled={status === 'error'}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              setAutoPlay((v) => !v)
            }}
            className={clsx(
              'flex h-7 w-7 items-center justify-center rounded-full transition disabled:opacity-40',
              autoPlay ? 'bg-pink-400 text-white hover:bg-pink-500' : 'bg-white/60 text-zinc-500 hover:bg-white/85 hover:text-pink-500',
            )}
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[1px]" />}
          </button>
        </div>

        {status === 'loading' && displayedFrame == null && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin text-pink-300" />
            <span>正在加载 Tina…</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="h-6 w-6 text-pink-400" />
            <p className="text-sm text-zinc-500">人物资源加载失败，请检查网络后重试</p>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                retry()
              }}
              className="rounded-full bg-pink-400 px-5 py-2 text-sm text-white transition hover:bg-pink-500"
            >
              重新加载
            </button>
          </div>
        )}
      </div>

    </div>
  )
}

export default Character360Viewer
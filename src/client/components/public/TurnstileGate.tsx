import { useEffect, useRef, useState } from 'react'
import { apiJson } from '../../lib/api'

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  remove?: (id: string) => void
}

function getTurnstile(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile
}

/** Cloudflare Turnstile 人机验证遮罩：验证通过后调用 onVerified */
export function TurnstileGate({ siteKey, onVerified }: { siteKey: string; onVerified: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let widgetId: string | undefined
    let cancelled = false

    const submitToken = async (token: string) => {
      try {
        await apiJson('/api/public/verify', 'POST', { token })
        if (!cancelled) onVerified()
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : '验证失败，请重试')
          const ts = getTurnstile()
          if (ts && widgetId) {
            ts.remove?.(widgetId)
            widgetId = ts.render(containerRef.current!, buildOptions())
          }
        }
      }
    }

    const buildOptions = () => ({
      sitekey: siteKey,
      theme: 'light',
      language: 'zh-cn',
      callback: (token: string) => {
        void submitToken(token)
      },
      'error-callback': () => setError('验证加载失败，请刷新页面重试'),
      'expired-callback': () => setError('验证已过期，请重新验证'),
    })

    const render = () => {
      const ts = getTurnstile()
      if (!ts || !containerRef.current || cancelled) return
      widgetId = ts.render(containerRef.current, buildOptions())
    }

    if (getTurnstile()) {
      render()
    } else {
      const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile]')
      if (existing) {
        existing.addEventListener('load', render)
      } else {
        const s = document.createElement('script')
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        s.async = true
        s.dataset.turnstile = '1'
        s.onload = render
        s.onerror = () => setError('验证服务加载失败，请检查网络后刷新重试')
        document.head.appendChild(s)
      }
    }

    return () => {
      cancelled = true
      const ts = getTurnstile()
      if (ts && widgetId) {
        try {
          ts.remove?.(widgetId)
        } catch {
          /* ignore */
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey])

  return (
    <div className="flex min-h-screen items-center justify-center bg-pink-50 px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center">
        <h1 className="font-serif text-2xl tracking-wide text-zinc-900">
          Tina's <span className="text-pink-400">衣橱</span>
        </h1>
        <p className="mt-2 text-sm text-zinc-400">先确认一下你不是机器人</p>
        <div ref={containerRef} className="mt-6 flex justify-center" />
        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
      </div>
    </div>
  )
}
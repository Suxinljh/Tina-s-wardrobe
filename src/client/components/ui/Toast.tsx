import { useCallback, useRef, useState } from 'react'

export type ToastType = 'info' | 'success' | 'error'

export interface ToastMessage {
  id: number
  msg: string
  type: ToastType
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const showToast = useCallback((msg: string, type: ToastType = 'info') => {
    window.clearTimeout(timer.current)
    setToast({ id: Date.now(), msg, type })
    timer.current = window.setTimeout(() => setToast(null), type === 'error' ? 4000 : 2400)
  }, [])

  return { toast, showToast }
}

export function ToastView({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null
  return (
    <div className="pointer-events-none fixed bottom-8 left-1/2 z-[95] -translate-x-1/2">
      <div
        className={
          'max-w-[86vw] rounded-full px-5 py-2.5 text-center text-sm text-white ' +
          (toast.type === 'error' ? 'bg-red-500/90' : 'bg-zinc-800/90')
        }
      >
        {toast.msg}
      </div>
    </div>
  )
}
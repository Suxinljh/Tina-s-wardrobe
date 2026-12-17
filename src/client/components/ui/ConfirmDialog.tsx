import type { ReactNode } from 'react'

export function ConfirmDialog({
  open,
  title,
  message,
  children,
  confirmText = '确定',
  cancelText = '取消',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message?: string
  /** 额外的操作按钮区（例如「保存并切换 / 放弃修改 / 取消」三选一场景） */
  children?: ReactNode
  confirmText?: string
  cancelText?: string
  danger?: boolean
  onConfirm?: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-900/25 p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-zinc-900">{title}</h3>
        {message && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-500">{message}</p>}
        {children ? (
          <div className="mt-6 flex flex-col gap-2">{children}</div>
        ) : (
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full bg-pink-50 px-4 py-2 text-sm text-zinc-500 transition hover:bg-pink-100"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={
                'rounded-full px-5 py-2 text-sm font-medium text-white transition ' +
                (danger ? 'bg-red-400 hover:bg-red-500' : 'bg-pink-400 hover:bg-pink-500')
              }
            >
              {confirmText}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
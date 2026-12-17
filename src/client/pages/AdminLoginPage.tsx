import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { ApiError, apiGet, apiJson } from '../lib/api'

export default function AdminLoginPage() {
  const navigate = useNavigate()
  const [checking, setChecking] = useState(true)
  const [authed, setAuthed] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    apiGet<{ username: string }>('/api/admin/me')
      .then(() => setAuthed(true))
      .catch(() => setAuthed(false))
      .finally(() => setChecking(false))
  }, [])

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-pink-50">
        <Loader2 className="h-6 w-6 animate-spin text-pink-400" />
      </div>
    )
  }
  if (authed) return <Navigate to="/admin" replace />

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await apiJson<{ username: string }>('/api/admin/login', 'POST', { username, password })
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '登录失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-pink-50 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-3xl bg-white p-8">
        <h1 className="text-center font-serif text-2xl tracking-wide text-zinc-900">
          Tina's <span className="text-pink-400">衣橱</span>
        </h1>
        <p className="mt-1.5 text-center text-xs uppercase tracking-[0.25em] text-zinc-400">管理台登录</p>

        <div className="mt-8 space-y-3">
          <input
            type="text"
            autoComplete="username"
            placeholder="用户名"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-2xl bg-pink-50 px-4 py-3 text-[15px] text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300"
          />
          <input
            type="password"
            autoComplete="current-password"
            placeholder="密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-2xl bg-pink-50 px-4 py-3 text-[15px] text-zinc-800 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-pink-300"
          />
        </div>

        {error && <p className="mt-3 text-center text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={submitting || !username || !password}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-pink-400 py-3 text-[15px] font-medium text-white transition hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          登录
        </button>
      </form>
    </div>
  )
}
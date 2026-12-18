import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage'
import AdminLoginPage from './pages/AdminLoginPage'
import AdminPage from './pages/AdminPage'
import TinaPage from './pages/TinaPage'
import AboutPage from './pages/AboutPage'

/** 全局拦截图片的右键保存、拖拽复制和复制选中内容 */
function useImageProtection() {
  useEffect(() => {
    const fromImg = (e: Event) => e.target instanceof Element && !!e.target.closest('img')
    const blockContextMenu = (e: Event) => {
      if (fromImg(e)) e.preventDefault()
    }
    const blockDragStart = (e: Event) => {
      if (fromImg(e)) e.preventDefault()
    }
    const blockCopy = (e: ClipboardEvent) => {
      if (fromImg(e)) {
        e.preventDefault()
        return
      }
      const sel = window.getSelection()
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const frag = sel.getRangeAt(0).cloneContents()
        if (frag.querySelector('img')) e.preventDefault()
      }
    }
    document.addEventListener('contextmenu', blockContextMenu)
    document.addEventListener('dragstart', blockDragStart)
    document.addEventListener('copy', blockCopy)
    return () => {
      document.removeEventListener('contextmenu', blockContextMenu)
      document.removeEventListener('dragstart', blockDragStart)
      document.removeEventListener('copy', blockCopy)
    }
  }, [])
}

export default function App() {
  useImageProtection()
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/360" element={<TinaPage />} />
      <Route path="/tina" element={<Navigate to="/360" replace />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
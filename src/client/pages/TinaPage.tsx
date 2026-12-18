import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Character360Viewer } from '../components/public/Character360Viewer'

const TINA_360_BASE_URL = '/media/tina/360-v1'
const TINA_360_FRAME_COUNT = 120

export default function TinaPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-pink-50">
      <div className="mx-auto flex min-h-screen max-w-[960px] flex-col px-4 pb-16 pt-8 md:px-8 md:pt-12">
        <header className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-sans text-3xl tracking-wide text-zinc-900 md:text-[40px]">
              Tina <span className="text-pink-400">360°</span>
            </h1>
            <p className="mt-1 text-[11px] uppercase tracking-[0.28em] text-zinc-400 md:text-xs">drag to spin</p>
          </div>
          <Link
            to="/"
            className="mb-1 flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-sm text-zinc-500 shadow-sm transition hover:bg-pink-100 hover:text-pink-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            回到衣橱
          </Link>
        </header>

        <main className="mt-8 flex flex-1 flex-col items-center justify-center md:mt-10">
          <Character360Viewer
            baseUrl={TINA_360_BASE_URL}
            frameCount={TINA_360_FRAME_COUNT}
            initialFrame={0}
            dragPixelsPerFrame={4}
            autoRotate={false}
            alt="Tina Q 版人物"
          />
        </main>
      </div>
    </div>
  )
}
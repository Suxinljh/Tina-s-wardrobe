import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Heart, Info, Package, Ruler, ShoppingBag, Sparkles } from 'lucide-react'
import type { PublicSession, PublicSite } from '../../shared/types'
import { ApiError, apiGet } from '../lib/api'
import { TurnstileGate } from '../components/public/TurnstileGate'
import { XiaohongshuIcon, XIAOHONGSHU_PROFILE_URL } from '../components/public/XiaohongshuIcon'

interface SectionProps {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}

function Section({ icon, title, children }: SectionProps) {
  return (
    <section className="rounded-3xl bg-white p-5 md:p-6">
      <h2 className="flex items-center gap-2.5 text-base font-medium text-zinc-900">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-pink-50 text-pink-500">{icon}</span>
        {title}
      </h2>
      <div className="mt-4 flex flex-col gap-2.5 text-[15px] leading-relaxed text-zinc-600">{children}</div>
    </section>
  )
}

export default function AboutPage() {
  const [session, setSession] = useState<PublicSession | null>(null)
  const [site, setSite] = useState<PublicSite | null>(null)
  const [siteKey, setSiteKey] = useState<string | null>(null)
  const [loadError, setLoadError] = useState('')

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

  const tina = site?.settings.tina
  const hasBodyStats = tina?.heightCm != null || tina?.weightKg != null
  const bodyStats = [
    tina?.heightCm != null ? `身高 ${tina.heightCm}cm` : null,
    tina?.weightKg != null ? `体重 ${tina.weightKg}kg` : null,
  ]
    .filter(Boolean)
    .join('、')

  return (
    <div className="min-h-screen bg-pink-50">
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 md:px-8 md:pt-10">
        <header className="flex items-center justify-between gap-3">
          <h1 className="font-sans text-[24px] leading-none tracking-wide text-zinc-900">
            关于 <span className="text-pink-400">Tina 的衣橱</span>
          </h1>
          <Link
            to="/"
            className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-white/80 px-3.5 text-sm text-zinc-700 transition hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            回到衣橱
          </Link>
        </header>

        {loadError && (
          <div className="mt-8 rounded-3xl bg-white p-8 text-center">
            <p className="flex items-center justify-center gap-2 text-sm text-zinc-500">
              <AlertCircle className="h-4 w-4 text-pink-400" />
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => void loadSite()}
              className="mt-4 rounded-full bg-pink-400 px-5 py-2 text-sm text-white hover:bg-pink-500"
            >
              重新加载
            </button>
          </div>
        )}

        <main className="mt-6 flex flex-col gap-4">
          <Section icon={<ShoppingBag className="h-4 w-4" />} title="这里卖的是什么">
            <p>这里是我自己的小衣橱，出的都是我自己用过的闲置，不是商家，也不是全新商品哈～</p>
            <p>最近准备搬家啦，衣服真的太多带不走，所以想给它们找个会穿、会喜欢它们的姐妹。</p>
            <p>以前买的很多衣服只穿过一两次，有的甚至完全没上过身，连吊牌都还在。</p>
          </Section>

          <Section icon={<Ruler className="h-4 w-4" />} title="关于我">
            {hasBodyStats ? (
              <p>
                我{bodyStats}，给你们做个上身和尺码参考～
              </p>
            ) : (
              <p>姐妹们可以参考我的身高体重和上身尺码，随时来问我呀～</p>
            )}
            <p>不过每件衣服的版型和尺码都会有点差别，页面里都标了尺码信息，拿不准的话欢迎来问我哈。</p>
            {tina?.note && <p className="text-pink-600">{tina.note}</p>}
          </Section>

          <Section icon={<Info className="h-4 w-4" />} title="购买须知">
            <p>衣服在买之前我都会先和宝子们沟通确认好款式、状态和细节，确认没问题再交易哈。</p>
            <p>正常情况下，卖出去的衣服是不退的，也不支持 7 天无理由退换，所以一定要确认好再下单哦～</p>
          </Section>

          <Section icon={<Sparkles className="h-4 w-4" />} title="实拍与状态">
            <p>全部都是实拍图，所见即所得！不过不同手机屏幕显示可能会有一点点色差，以收到的实物为准哈。</p>
            <p>二手物品难免有一点点使用痕迹，我都会尽量如实说明，介意的宝子慎拍～</p>
          </Section>

          <Section icon={<Package className="h-4 w-4" />} title="包装与发货">
            <p>衣服都会整理干净、包装好再寄出，发货前也会再确认一次细节～</p>
          </Section>

          <Section icon={<Heart className="h-4 w-4" />} title="怎么找我">
            <p>看中哪件或者有啥问题，都可以来小红书找我呀，只在这个账号沟通和交易哦：</p>
            <a
              href={XIAOHONGSHU_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#ff2442] text-sm font-medium text-white transition hover:bg-[#e01f3b]"
            >
              <XiaohongshuIcon className="h-6 w-auto" />
              去小红书找我
            </a>
            <p className="overflow-hidden text-xs leading-5 text-zinc-400 [word-break:break-all]">
              {XIAOHONGSHU_PROFILE_URL}
            </p>
          </Section>
        </main>
      </div>
    </div>
  )
}
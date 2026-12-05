import { useState } from 'react'
import { ArrowRight, BookOpen, Eye, EyeOff, LockKeyhole, NotebookPen, Sparkles } from 'lucide-react'

export default function LoginPage({ password, onPasswordChange, onSubmit, busy, error }) {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100/60 px-4 py-10 sm:px-8">
      <div className="w-full max-w-5xl">
        <div className="overflow-hidden rounded-3xl border border-amber-200/80 bg-white shadow-xl shadow-amber-900/5 md:grid md:grid-cols-2">
          <section aria-label="关于 PhraseCraft" className="relative overflow-hidden bg-gradient-to-br from-amber-500 to-orange-500 p-6 text-white sm:p-10 md:flex md:flex-col md:justify-between md:p-12">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/20" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 -left-20 h-96 w-96 rounded-full border-[48px] border-white/10" />
            <div className="relative flex items-center gap-3">
              <span className="rounded-2xl border border-white/30 bg-white/15 p-2.5"><BookOpen className="h-6 w-6" aria-hidden="true" /></span>
              <span className="text-2xl font-bold tracking-tight">PhraseCraft</span>
            </div>
            <div className="relative mt-6 md:my-16">
              <p className="mb-4 hidden text-xs font-semibold uppercase tracking-[0.2em] text-amber-100 md:block">A little practice, a natural voice.</p>
              <h1 className="text-xl font-bold leading-relaxed tracking-tight md:text-4xl md:leading-relaxed">读懂语块，<br className="hidden md:block" />积累表达，<br className="hidden md:block" />把想法说得自然。</h1>
              <p className="mt-5 hidden max-w-xs text-sm leading-7 text-amber-50 md:block">从一个词、一句话开始，让每次学习都成为下一次开口的底气。</p>
            </div>
            <div className="relative mt-8 hidden flex-wrap gap-x-5 gap-y-3 border-t border-white/25 pt-5 text-xs text-amber-50 md:flex">
              <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4" aria-hidden="true" />理解与表达</span>
              <span className="inline-flex items-center gap-2"><NotebookPen className="h-4 w-4" aria-hidden="true" />收藏与温习</span>
            </div>
          </section>

          <section aria-labelledby="login-title" className="flex flex-col justify-center px-7 py-10 sm:px-12 md:py-14">
            <span className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><LockKeyhole className="h-5 w-5" aria-hidden="true" /></span>
            <h2 id="login-title" className="text-2xl font-bold tracking-tight text-gray-900">欢迎回来</h2>
            <p className="mb-8 mt-3 text-sm leading-6 text-gray-500">登录 PhraseCraft，继续积累你的表达。</p>
            <form onSubmit={onSubmit} className="space-y-5">
              <div>
                <label htmlFor="login-password" className="mb-2 block text-sm font-semibold text-gray-700">登录密码</label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                  <input
                    id="login-password"
                    name="password"
                    className="w-full rounded-xl border border-amber-200 bg-amber-50/30 py-3.5 pl-11 pr-12 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100 disabled:opacity-60"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="请输入你的登录密码"
                    value={password}
                    onChange={e => onPasswordChange(e.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'login-error' : undefined}
                    disabled={busy}
                    required
                  />
                  <button type="button" onClick={() => setShowPassword(current => !current)} aria-label={showPassword ? '隐藏密码' : '显示密码'} aria-pressed={showPassword} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-400 transition hover:bg-amber-100 hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {error && <p id="login-error" role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">{error}</p>}
              <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-orange-500/15 transition hover:from-amber-600 hover:to-orange-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200 disabled:cursor-wait disabled:opacity-60">
                {busy ? '正在登录…' : '登录，开始学习'}{!busy && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </form>
            <p className="mt-6 text-center text-xs leading-6 text-gray-400">你的学习记录，随时回来接着读。</p>
          </section>
        </div>
        <p className="mt-6 text-center text-xs tracking-wide text-amber-900/40">PhraseCraft · 每天积累一点，自然表达多一点。</p>
      </div>
    </main>
  )
}

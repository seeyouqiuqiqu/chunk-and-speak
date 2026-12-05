import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, NotebookPen, LogOut } from 'lucide-react'
import toast from 'react-hot-toast'
import LoginPage from './components/LoginPage.jsx'
import Notebook from './components/Notebook.jsx'
import { api } from './services/notebookApi.js'
import InputPanel from './components/InputPanel.jsx'
import OutputPanel from './components/OutputPanel.jsx'
import { parseTextStream } from './services/parseApi.js'
import {
  PARSE_MODES,
  containsChinese,
  detectParseMode,
  hasMeaningfulContent,
} from './utils/wordUtils.js'

const FIRST_BYTE_TIMEOUT_MS = 60000

export default function App() {
  const [authenticated, setAuthenticated] = useState(null)
  const [password,setPassword] = useState('')
  const [loginError,setLoginError] = useState('')
  const [loginBusy,setLoginBusy] = useState(false)
  const [page,setPage] = useState('query')
  const [snapshot,setSnapshot] = useState(null)
  const [saveState,setSaveState] = useState('idle')
  const savingRef = useRef(false)
  useEffect(() => {api('/auth/session').then(x => setAuthenticated(x.authenticated)).catch(e => {setLoginError(e.message);setAuthenticated(false)})},[])
  async function login(e) {
    e.preventDefault();setLoginBusy(true);setLoginError('')
    try {await api('/auth/login',{method:'POST',body:JSON.stringify({password})});setPassword('');setAuthenticated(true)} catch(e) {setLoginError(e.message)} finally {setLoginBusy(false)}
  }
  async function save() {
    if (!snapshot || savingRef.current || saveState === 'saved') return
    savingRef.current = true;setSaveState('saving')
    try {await api('/notes',{method:'POST',body:JSON.stringify(snapshot)});setSaveState('saved');toast.success('已保存到笔记本')} catch(e) {setSaveState('failed');toast.error(e.message)} finally {savingRef.current = false}
  }
  const [value, setValue] = useState('')
  const [uiMode, setUiMode] = useState(PARSE_MODES.AUTO)
  const [content, setContent] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [parseMode, setParseMode] = useState(null)

  const abortRef = useRef(null)
  const timeoutRef = useRef(null)
  const outputRef = useRef(null)
  const userStoppedRef = useRef(false)

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const handleStop = useCallback(() => {
    userStoppedRef.current = true
    abortRef.current?.abort()
    clearTimers()
    setIsLoading(false)
    toast('已停止生成')
  }, [clearTimers])

  const handleSubmit = useCallback(async () => {
    if (savingRef.current) {toast('请等待当前保存完成');return}
    const trimmed = value.trim()

    if (!trimmed || !hasMeaningfulContent(trimmed)) {
      toast.error(
        uiMode === PARSE_MODES.CHINESE_TO_ENGLISH
          ? '请输入需要转换的中文内容'
          : '请输入需要解析的内容'
      )
      return
    }

    if (trimmed.length > 10000) {
      toast.error('输入内容过长，请缩短后重试')
      return
    }

    let resolvedMode
    try {
      resolvedMode = detectParseMode(trimmed, uiMode)
    } catch {
      toast.error('不支持的解析模式')
      return
    }

    if (resolvedMode === 'invalid') {
      if (uiMode === PARSE_MODES.CHINESE_TO_ENGLISH) {
        toast.error('请输入需要转换的中文内容')
      } else if (uiMode === PARSE_MODES.ENGLISH) {
        toast.error('请输入有效的英文单词、短语或句子')
      } else {
        toast.error('请输入有效的英文单词、短语、句子，或想表达的中文')
      }
      return
    }

    if (
      uiMode === PARSE_MODES.ENGLISH &&
      containsChinese(trimmed)
    ) {
      toast('当前内容以中文为主，建议切换到「中文转口语」模式', {
        icon: '💡',
      })
    }

    abortRef.current?.abort()
    clearTimers()

    const controller = new AbortController()
    abortRef.current = controller
    userStoppedRef.current = false

    timeoutRef.current = setTimeout(() => {
      controller.abort()
    }, FIRST_BYTE_TIMEOUT_MS)

    setSnapshot(null)
    setSaveState('idle')
    setIsLoading(true)
    setContent('')
    setError('')
    setParseMode(resolvedMode)

    let gotFirstByte = false

    try {
      let actualMode = resolvedMode
      const fullOutput = await parseTextStream(trimmed, {
        mode: uiMode,
        signal: controller.signal,
        onMode: (serverMode) => {
          if (
            serverMode === PARSE_MODES.VOCABULARY ||
            serverMode === PARSE_MODES.CHUNK ||
            serverMode === PARSE_MODES.CHINESE_TO_ENGLISH
          ) {
            if (abortRef.current !== controller) return
            actualMode = serverMode
            setParseMode(serverMode)
          }
        },
        onChunk: (chunk) => {
          if (abortRef.current !== controller) return
          if (!gotFirstByte) {
            gotFirstByte = true
            clearTimers()
          }
          setContent((prev) => prev + chunk)
        },
      })
      if (!controller.signal.aborted && fullOutput.trim()) setSnapshot({id:crypto.randomUUID(),input:value,mode:uiMode,resolvedMode:actualMode,output:fullOutput})
    } catch (err) {
      if (abortRef.current !== controller) return
      if (err?.name === 'AbortError') {
        if (!userStoppedRef.current) {
          const msg = '解析超时，请检查网络或重试'
          setError(msg)
          toast.error(msg)
        }
      } else if (err?.code === 'STREAM_ERROR') {
        setError(err.message)
        toast.error(err.message)
        if (err.partial) setContent(err.partial)
      } else {
        const msg = err?.message || '解析服务暂时不可用，请检查服务配置'
        setError(msg)
        toast.error(msg)
      }
    } finally {
      if (abortRef.current !== controller) return
      clearTimers()
      setIsLoading(false)
      abortRef.current = null
    }
  }, [value, uiMode, clearTimers])

  useEffect(() => {
    if (!isLoading || !outputRef.current) return
    outputRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [content, isLoading])

  useEffect(() => {
    if (!authenticated || page !== 'query') return
    const onKeyDown = (e) => {
      if (e.key !== 'Enter') return
      if (!(e.metaKey || e.ctrlKey)) return
      e.preventDefault()
      if (!isLoading) handleSubmit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSubmit, isLoading, authenticated, page])

  if (authenticated === null) return <p className="p-8">正在检查登录…</p>
  if (!authenticated) return <LoginPage password={password} onPasswordChange={setPassword} onSubmit={login} busy={loginBusy} error={loginError} />

  return (
    <div className="min-h-screen">
      <header className="border-b border-amber-200 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-6 md:px-6">
          <BookOpen className="h-8 w-8 shrink-0 opacity-90" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
              PhraseCraft
            </h1>
            <p className="mt-0.5 text-sm text-amber-100 md:text-base">
              读懂语块，积累表达，把想法说得自然。
            </p>
          </div>
          <nav aria-label="账户与笔记本" className="flex w-full items-center justify-end gap-2 pt-2 sm:w-auto sm:pt-0">
            <button
              onClick={() => setPage(current => current === 'notebook' ? 'query' : 'notebook')}
              aria-pressed={page === 'notebook'}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-orange-500 ${page === 'notebook' ? 'border-white bg-white text-amber-800' : 'border-white/60 bg-white/95 text-amber-800 hover:bg-amber-50'}`}
            >
              <NotebookPen className="h-4 w-4" aria-hidden="true" />笔记本
            </button>
            <button
              onClick={async () => {try {await api('/auth/logout',{method:'POST'});abortRef.current?.abort();setAuthenticated(false);setPage('query');setSnapshot(null);setContent('')} catch(e) {toast.error(e.message)}}}
              className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:border-white/70 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />退出登录
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-6 md:py-8">
        {page === 'notebook' ? <Notebook onBack={() => setPage('query')} onDelete={id => {if (snapshot?.id === id) {setSnapshot(null);setSaveState('idle')}}} /> : <>
        <InputPanel
          value={value}
          onChange={setValue}
          onSubmit={handleSubmit}
          onStop={handleStop}
          isLoading={isLoading}
          uiMode={uiMode}
          onUiModeChange={setUiMode}
        />
        <div ref={outputRef}>
          <button className="mb-3 rounded bg-amber-500 px-4 py-2 disabled:opacity-50" onClick={save} disabled={!snapshot || isLoading || saveState === 'saving' || saveState === 'saved'}>{isLoading ? '生成中，完成后可保存' : saveState === 'saving' ? '保存中…' : saveState === 'saved' ? '已保存到笔记本' : saveState === 'failed' ? '保存失败，点击重试' : snapshot ? '保存到笔记本' : '请完成生成后保存（取消或失败不可保存）'}</button>
          <span role="status">{saveState === 'saved' ? '保存成功' : saveState === 'failed' ? '保存失败，可重试' : ''}</span>
          <OutputPanel
            content={content}
            isLoading={isLoading}
            error={error}
            mode={parseMode}
          />
        </div>
        </>}
      </main>

      <footer className="py-6 text-center text-xs text-gray-400">
        Powered by Lexical Chunking Method
      </footer>
    </div>
  )
}

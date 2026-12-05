import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, BookOpen, Clock3, NotebookPen, RefreshCw, Trash2 } from 'lucide-react'
import { api } from '../services/notebookApi.js'
import { getModeLabel, getModeBadgeClass } from '../utils/wordUtils.js'
import OutputPanel from './OutputPanel.jsx'

const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-sm font-medium text-amber-800 shadow-sm transition hover:border-amber-300 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-50'
const formatTime = time => new Date(time).toLocaleString('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', year: 'numeric' })
const queryLabels = {auto: '自动识别', english: '英文解析', chinese_to_english: '中文转口语', vocabulary: '词汇精讲', chunk: '英文语块拆解'}

export default function Notebook({ onDelete, onBack }) {
  const [rows, setRows] = useState([])
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)

  async function load() {
    setError(''); setBusy(true)
    try { setRows(await api('/notes')) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  useEffect(() => { load() }, [])

  async function open(id) {
    setBusy(true); setError('')
    try { setSelected(await api(`/notes/${id}`)) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function remove(id) {
    setBusy(true); setError('')
    try {
      await api(`/notes/${id}`, { method: 'DELETE' })
      if (selected?.id === id) setSelected(null)
      onDelete(id)
      await load()
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  return (
    <section aria-labelledby="notebook-title" className="space-y-5">
      <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><NotebookPen className="h-6 w-6" aria-hidden="true" /></span>
            <div>
              <h2 id="notebook-title" className="text-xl font-bold text-amber-900">我的笔记本</h2>
              <p className="mt-1 text-sm text-gray-500">留住每一次学习，随时回来温习。</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden="true" />继续学习</button>
            <button className={buttonClass} onClick={load} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />刷新</button>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-amber-100 pt-4 text-xs text-gray-500">
          <span>已保存 <span className="font-semibold text-amber-800">{rows.length}</span> 条学习记录</span>
          <span>按保存时间 · 最新在前</span>
        </div>
      </div>

      {busy && <p role="status" className="px-1 text-sm text-amber-700">正在读取笔记…</p>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}，请刷新或重试操作。</div>}

      {!busy && !error && !rows.length ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-amber-300 bg-white/70 px-6 py-16 text-center">
          <span className="mb-5 rounded-2xl bg-amber-100 p-4 text-amber-600"><BookOpen className="h-8 w-8" aria-hidden="true" /></span>
          <h3 className="text-lg font-semibold text-amber-900">把值得复习的表达，收进笔记本</h3>
          <p className="mb-6 mt-2 max-w-sm text-sm leading-6 text-gray-500">生成完成后，点击「保存到笔记本」，就能在这里找到完整的学习内容。</p>
          <button className={buttonClass} onClick={onBack}>开始学习<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      ) : rows.length > 0 && (
        <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside aria-label="已保存的学习记录" className="min-w-0 space-y-3">
            {rows.map(row => (
              <div key={row.id} className={`overflow-hidden rounded-2xl border shadow-sm transition ${selected?.id === row.id ? 'border-amber-400 bg-amber-50 ring-1 ring-amber-300' : 'border-amber-200 bg-white hover:border-amber-300'}`}>
                <button className="block w-full p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 disabled:opacity-60" disabled={busy} onClick={() => open(row.id)} aria-pressed={selected?.id === row.id}>
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getModeBadgeClass(row.resolvedMode)}`}>{getModeLabel(row.resolvedMode)}</span>
                  <span className="mt-3 block line-clamp-2 break-words text-base font-semibold leading-6 text-gray-800">{row.input}</span>
                  <span className="mt-3 flex items-center gap-1.5 text-xs text-gray-500"><Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{formatTime(row.savedAt)}</span>
                </button>
                <div className="flex justify-end border-t border-amber-100 px-3 py-2">
                  <button disabled={busy} onClick={() => remove(row.id)} aria-label={`删除笔记：${row.input.slice(0,30)}`} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-gray-500 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />删除</button>
                </div>
              </div>
            ))}
          </aside>
          <div className="min-w-0">
            {selected ? (
              <article className="space-y-4" aria-label="笔记详情">
                <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm md:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-amber-800">当时的输入</h3>
                    <span className="text-xs text-gray-500">{formatTime(selected.savedAt)} 保存</span>
                  </div>
                  <p className="whitespace-pre-wrap break-words rounded-xl border border-amber-100 bg-amber-50/60 p-4 leading-7 text-gray-800">{selected.input}</p>
                  <p className="mt-3 text-xs text-gray-500">查询模式：{queryLabels[selected.mode] || selected.mode}</p>
                </div>
                <OutputPanel content={selected.output} mode={selected.resolvedMode} isLoading={false} error="" />
              </article>
            ) : (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
                <BookOpen className="mb-4 h-9 w-9 text-amber-300" aria-hidden="true" />
                <h3 className="font-semibold text-amber-900">打开一条笔记，重温学过的表达</h3>
                <p className="mt-2 text-sm text-gray-500">选择学习记录，即可查看原始输入与完整结果。</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

import ModeSelector from './ModeSelector.jsx'
import LoadingSpinner from './LoadingSpinner.jsx'
import { getExamplesForUiMode } from '../data/examples.js'
import {
  PARSE_MODES,
  countEnglishWords,
  containsChinese,
  detectParseMode,
  getModeBadgeClass,
  getPlaceholder,
  getStatusHint,
  getSubmitLabel,
} from '../utils/wordUtils.js'

export default function InputPanel({
  value,
  onChange,
  onSubmit,
  onStop,
  isLoading,
  uiMode,
  onUiModeChange,
}) {
  const wordCount = countEnglishWords(value)
  const resolvedMode = (() => {
    try {
      return detectParseMode(value, uiMode)
    } catch {
      return 'invalid'
    }
  })()

  const canSubmit = resolvedMode !== 'invalid' && !isLoading
  const examples = getExamplesForUiMode(uiMode)
  const statusHint = getStatusHint(uiMode, resolvedMode)
  const showEnglishChineseTip =
    uiMode === PARSE_MODES.ENGLISH &&
    containsChinese(value) &&
    value.trim().length > 0

  return (
    <section
      className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm md:p-6"
      aria-labelledby="input-panel-title"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2
          id="input-panel-title"
          className="text-lg font-bold text-amber-800"
        >
          输入内容
        </h2>
        <ModeSelector
          value={uiMode}
          onChange={onUiModeChange}
          disabled={isLoading}
        />
      </div>

      <label htmlFor="english-input" className="sr-only">
        输入框
      </label>
      <textarea
        id="english-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={getPlaceholder(uiMode)}
        rows={10}
        disabled={isLoading}
        className="min-h-[220px] w-full resize-y rounded-xl border-2 border-amber-200 px-4 py-3 text-gray-800 placeholder-gray-400 transition-all focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200 disabled:cursor-not-allowed disabled:bg-gray-50"
      />

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
          {statusHint && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${getModeBadgeClass(resolvedMode)}`}
            >
              {statusHint}
            </span>
          )}
          {uiMode !== PARSE_MODES.CHINESE_TO_ENGLISH && wordCount > 0 && (
            <span className="text-gray-500">{wordCount} 个英文单词</span>
          )}
          {!statusHint && (
            <span className="text-gray-500">等待输入…</span>
          )}
        </div>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
          {examples.map((example) => (
            <button
              key={example.id}
              type="button"
              disabled={isLoading}
              onClick={() => onChange(example.text)}
              className="shrink-0 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {example.label}
            </button>
          ))}
        </div>
      </div>

      {showEnglishChineseTip && (
        <p className="mt-2 text-sm text-amber-700">
          当前内容以中文为主，建议切换到「中文转口语」模式
        </p>
      )}

      <div className="mt-4">
        {isLoading ? (
          <button
            type="button"
            onClick={onStop}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-white px-6 py-3 font-semibold text-amber-700 transition-colors hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <LoadingSpinner className="h-5 w-5" />
            正在生成…
          </button>
        ) : (
          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-semibold text-white shadow-md transition-colors hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2"
          >
            {getSubmitLabel(resolvedMode)}
          </button>
        )}
      </div>
    </section>
  )
}

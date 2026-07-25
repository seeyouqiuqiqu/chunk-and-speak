import { PARSE_MODES } from '../utils/wordUtils.js'

const OPTIONS = [
  { value: PARSE_MODES.AUTO, label: '自动识别' },
  { value: PARSE_MODES.ENGLISH, label: '英文解析' },
  { value: PARSE_MODES.CHINESE_TO_ENGLISH, label: '中文转口语' },
]

export default function ModeSelector({ value, onChange, disabled }) {
  return (
    <div
      className="inline-flex w-full max-w-md rounded-xl border border-amber-200 bg-amber-50/80 p-1"
      role="radiogroup"
      aria-label="解析模式"
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              active
                ? 'bg-white text-amber-800 shadow-sm'
                : 'text-amber-700/80 hover:text-amber-900'
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

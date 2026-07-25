import { useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'
import CopyButton from './CopyButton.jsx'
import {
  splitMainSections,
  extractLabeledEnglish,
  parseToneVersions,
  parsePatternCards,
} from '../utils/markdownSections.js'

const markdownComponents = {
  h2: ({ children }) => (
    <h2 className="mt-6 mb-3 flex items-center gap-2 border-l-4 border-amber-500 pl-3 text-lg font-bold text-amber-800 first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 text-base font-semibold text-amber-800">{children}</h3>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-amber-200">
      <table>{children}</table>
    </div>
  ),
}

function MarkdownBody({ content, className = '' }) {
  if (!content?.trim()) return null
  return (
    <div className={`markdown-body ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

function ModuleShell({ index, title, children }) {
  return (
    <article className="mb-6 rounded-xl border border-amber-100 bg-white p-4 shadow-sm md:p-5">
      <h2 className="mb-3 flex items-center gap-2 border-l-4 border-amber-500 pl-3 text-lg font-bold text-amber-800">
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-white">
          {index}
        </span>
        {title}
      </h2>
      {children}
    </article>
  )
}

function RecommendedCard({ body }) {
  const english = extractLabeledEnglish(body)
  return (
    <div className="relative rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 to-orange-50 p-4 pr-14 md:p-5">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-700">
        最推荐 · 优先使用
      </p>
      <MarkdownBody content={body} />
      {english && (
        <CopyButton
          text={english}
          label="复制最推荐英文表达"
          successMessage="英文表达已复制"
        />
      )}
    </div>
  )
}

function ToneCard({ title, body, variant }) {
  const styles = {
    daily: 'border-blue-200 bg-blue-50',
    casual: 'border-green-200 bg-green-50',
    polite: 'border-violet-200 bg-violet-50',
  }
  const titleStyles = {
    daily: 'text-blue-800',
    casual: 'text-green-800',
    polite: 'text-violet-800',
  }
  const english = extractLabeledEnglish(body)

  return (
    <div
      className={`relative mb-3 rounded-xl border-2 p-4 pr-14 ${styles[variant] || styles.daily}`}
    >
      <h4 className={`mb-2 font-bold ${titleStyles[variant] || titleStyles.daily}`}>
        {title}
      </h4>
      <MarkdownBody content={body} />
      {english && (
        <CopyButton
          text={english}
          label={`复制${title}`}
          successMessage="英文表达已复制"
        />
      )}
    </div>
  )
}

function PatternCard({ card }) {
  return (
    <div className="relative mb-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 pr-14">
      {card.pattern && (
        <>
          <p className="text-xs font-semibold text-amber-700">句型</p>
          <p className="mb-2 font-semibold text-amber-900">{card.pattern}</p>
        </>
      )}
      {card.meaning && (
        <p className="mb-2 text-sm text-gray-600">
          <span className="font-medium text-gray-800">中文意思：</span>
          {card.meaning}
        </p>
      )}
      {card.example && (
        <p className="text-gray-800">
          <span className="text-sm font-medium text-amber-700">使用示例：</span>{' '}
          {card.example}
        </p>
      )}
      {card.translation && (
        <p className="mt-1 text-sm text-gray-600">{card.translation}</p>
      )}
      {!card.pattern && <MarkdownBody content={card.raw} />}
      {card.pattern && (
        <CopyButton
          text={card.pattern}
          label="复制句型"
          successMessage="英文表达已复制"
        />
      )}
    </div>
  )
}

export default function ChineseToEnglishOutput({ content }) {
  const sections = useMemo(() => splitMainSections(content), [content])

  if (!sections.length) {
    return (
      <div className="markdown-body">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeSanitize]}
          components={markdownComponents}
        >
          {content}
        </ReactMarkdown>
      </div>
    )
  }

  return (
    <div>
      {sections.map((section) => {
        if (section.index === 2) {
          return (
            <ModuleShell key={section.index} index={2} title={section.title}>
              <RecommendedCard body={section.body} />
            </ModuleShell>
          )
        }

        if (section.index === 3) {
          const tones = parseToneVersions(section.body)
          return (
            <ModuleShell key={section.index} index={3} title={section.title}>
              {tones.daily && (
                <ToneCard title="自然日常版" body={tones.daily} variant="daily" />
              )}
              {tones.casual && (
                <ToneCard title="随性口语版" body={tones.casual} variant="casual" />
              )}
              {tones.polite && (
                <ToneCard title="礼貌稳妥版" body={tones.polite} variant="polite" />
              )}
              {!tones.daily && !tones.casual && !tones.polite && (
                <MarkdownBody content={section.body} />
              )}
            </ModuleShell>
          )
        }

        if (section.index === 6) {
          const cards = parsePatternCards(section.body)
          return (
            <ModuleShell key={section.index} index={6} title={section.title}>
              {cards.length > 0 ? (
                cards.map((card, i) => <PatternCard key={i} card={card} />)
              ) : (
                <MarkdownBody content={section.body} />
              )}
            </ModuleShell>
          )
        }

        return (
          <ModuleShell
            key={section.index || section.title}
            index={section.index}
            title={section.title}
          >
            <MarkdownBody content={section.body} />
          </ModuleShell>
        )
      })}
    </div>
  )
}

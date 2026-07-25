/**
 * 解析模式常量与展示文案（前端）
 */

export const PARSE_MODES = {
  AUTO: 'auto',
  ENGLISH: 'english',
  VOCABULARY: 'vocabulary',
  CHUNK: 'chunk',
  CHINESE_TO_ENGLISH: 'chinese_to_english',
}

const CHINESE_RE = /[\u3400-\u4DBF\u4E00-\u9FFF]/

export function countEnglishWords(text) {
  if (!text || typeof text !== 'string') return 0
  const matches = text.trim().match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)
  return matches ? matches.length : 0
}

export function containsChinese(text) {
  if (!text || typeof text !== 'string') return false
  return CHINESE_RE.test(text)
}

export function hasMeaningfulContent(text) {
  if (!text || typeof text !== 'string') return false
  const stripped = text.trim().replace(/[\s\p{P}\p{S}]+/gu, '')
  return stripped.length > 0
}

/**
 * @returns {'vocabulary'|'chunk'|'chinese_to_english'|'invalid'}
 */
export function detectParseMode(text, requestedMode = PARSE_MODES.AUTO) {
  const mode = (requestedMode || PARSE_MODES.AUTO).trim()
  const allowed = [
    PARSE_MODES.AUTO,
    PARSE_MODES.ENGLISH,
    PARSE_MODES.VOCABULARY,
    PARSE_MODES.CHUNK,
    PARSE_MODES.CHINESE_TO_ENGLISH,
  ]
  if (!allowed.includes(mode)) {
    throw new Error('Unsupported parse mode')
  }

  const normalized = (text || '').trim()
  if (!normalized || !hasMeaningfulContent(normalized)) {
    return 'invalid'
  }

  if (
    mode === PARSE_MODES.VOCABULARY ||
    mode === PARSE_MODES.CHUNK ||
    mode === PARSE_MODES.CHINESE_TO_ENGLISH
  ) {
    return mode
  }

  if (mode === PARSE_MODES.ENGLISH) {
    const wordCount = countEnglishWords(normalized)
    if (wordCount >= 1 && wordCount <= 2) return PARSE_MODES.VOCABULARY
    if (wordCount >= 3) return PARSE_MODES.CHUNK
    return 'invalid'
  }

  if (containsChinese(normalized)) {
    return PARSE_MODES.CHINESE_TO_ENGLISH
  }

  const wordCount = countEnglishWords(normalized)
  if (wordCount >= 1 && wordCount <= 2) return PARSE_MODES.VOCABULARY
  if (wordCount >= 3) return PARSE_MODES.CHUNK
  return 'invalid'
}

export function getModeLabel(mode) {
  switch (mode) {
    case PARSE_MODES.VOCABULARY:
      return '词汇精讲'
    case PARSE_MODES.CHUNK:
      return '英文语块拆解'
    case PARSE_MODES.CHINESE_TO_ENGLISH:
      return '中文转口语'
    default:
      return ''
  }
}

export function getModeBadgeClass(mode) {
  switch (mode) {
    case PARSE_MODES.VOCABULARY:
      return 'bg-sky-100 text-sky-800'
    case PARSE_MODES.CHUNK:
      return 'bg-amber-100 text-amber-800'
    case PARSE_MODES.CHINESE_TO_ENGLISH:
      return 'bg-violet-100 text-violet-800'
    default:
      return 'bg-gray-100 text-gray-600'
  }
}

export function getSubmitLabel(resolvedMode) {
  switch (resolvedMode) {
    case PARSE_MODES.VOCABULARY:
      return '深度讲解'
    case PARSE_MODES.CHUNK:
      return '一键解析'
    case PARSE_MODES.CHINESE_TO_ENGLISH:
      return '转换为地道英语'
    default:
      return '一键解析'
  }
}

export function getPlaceholder(uiMode) {
  if (uiMode === PARSE_MODES.ENGLISH) {
    return 'Enter an English word, phrase, sentence, or paragraph...'
  }
  if (uiMode === PARSE_MODES.CHINESE_TO_ENGLISH) {
    return '输入你想用英语表达的中文内容……'
  }
  return '输入英文单词、短语、句子，或输入想表达的中文……'
}

export function getStatusHint(uiMode, resolvedMode) {
  if (!resolvedMode || resolvedMode === 'invalid') return ''
  const label = getModeLabel(resolvedMode)
  if (uiMode === PARSE_MODES.AUTO) {
    return `已识别：${label}`
  }
  return `当前模式：${label}`
}

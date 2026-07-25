/**
 * 解析模式与输入检测（前后端保持一致的核心规则）
 */

export const PARSE_MODES = {
  AUTO: 'auto',
  ENGLISH: 'english',
  VOCABULARY: 'vocabulary',
  CHUNK: 'chunk',
  CHINESE_TO_ENGLISH: 'chinese_to_english',
}

const CHINESE_RE = /[\u3400-\u4DBF\u4E00-\u9FFF]/
const ALLOWED_REQUEST_MODES = [
  PARSE_MODES.AUTO,
  PARSE_MODES.ENGLISH,
  PARSE_MODES.VOCABULARY,
  PARSE_MODES.CHUNK,
  PARSE_MODES.CHINESE_TO_ENGLISH,
]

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
  // 去掉空白与常见标点后仍有内容
  const stripped = text
    .trim()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
  return stripped.length > 0
}

/**
 * @param {string} text
 * @param {string} [requestedMode='auto']
 * @returns {'vocabulary'|'chunk'|'chinese_to_english'|'invalid'}
 */
export function detectParseMode(text, requestedMode = PARSE_MODES.AUTO) {
  const mode = (requestedMode || PARSE_MODES.AUTO).trim()
  if (!ALLOWED_REQUEST_MODES.includes(mode)) {
    throw new Error('Unsupported parse mode')
  }

  const normalized = (text || '').trim()
  if (!normalized || !hasMeaningfulContent(normalized)) {
    return 'invalid'
  }

  // 手动指定具体模式
  if (
    mode === PARSE_MODES.VOCABULARY ||
    mode === PARSE_MODES.CHUNK ||
    mode === PARSE_MODES.CHINESE_TO_ENGLISH
  ) {
    return mode
  }

  // 「英文解析」：按英文词数细分，忽略中文自动分流
  if (mode === PARSE_MODES.ENGLISH) {
    const wordCount = countEnglishWords(normalized)
    if (wordCount >= 1 && wordCount <= 2) return PARSE_MODES.VOCABULARY
    if (wordCount >= 3) return PARSE_MODES.CHUNK
    return 'invalid'
  }

  // 自动识别
  if (containsChinese(normalized)) {
    return PARSE_MODES.CHINESE_TO_ENGLISH
  }

  const wordCount = countEnglishWords(normalized)
  if (wordCount >= 1 && wordCount <= 2) return PARSE_MODES.VOCABULARY
  if (wordCount >= 3) return PARSE_MODES.CHUNK
  return 'invalid'
}

/** 前端展示用：根据输入预估自动识别结果 */
export function previewAutoMode(text) {
  try {
    return detectParseMode(text, PARSE_MODES.AUTO)
  } catch {
    return 'invalid'
  }
}

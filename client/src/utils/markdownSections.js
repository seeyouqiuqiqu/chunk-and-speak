/** 将 Markdown 按 ## 模块标题切分 */
export function splitMainSections(markdown) {
  if (!markdown?.trim()) return []

  const parts = markdown.split(/(?=^##\s+\d+\.)/m).filter(Boolean)
  return parts.map((part) => {
    const match = part.match(/^##\s+(\d+)\.\s*(.+?)\s*\n([\s\S]*)$/)
    if (!match) {
      return { index: 0, title: '', body: part.trim(), raw: part.trim() }
    }
    return {
      index: Number(match[1]),
      title: match[2].trim(),
      body: match[3].trim(),
      raw: part.trim(),
    }
  })
}

/** 去掉模型偶尔包在英文外的成对引号，避免复制结果带引号 */
export function stripWrappingQuotes(text) {
  const trimmed = (text || '').trim()
  if (trimmed.length < 2) return trimmed
  const first = trimmed[0]
  const last = trimmed[trimmed.length - 1]
  const pairs = [
    ['"', '"'],
    ['“', '”'],
    ["'", "'"],
  ]
  if (pairs.some(([open, close]) => first === open && last === close)) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed
}

/** 从口语版本块中提取英文改写（用于复制） */
export function extractEnglishRewrite(body) {
  const match = body.match(
    /\*\*英文改写：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*中文直译|\n\s*###|\n\s*##|$)/i
  )
  if (match) return stripWrappingQuotes(match[1])
  // 兜底：取第一个非空段落
  const para = body.split('\n\n').find((p) => /[a-zA-Z]/.test(p))
  return stripWrappingQuotes(para?.replace(/^[-*]\s*/, '') || body)
}

/** 解析第 4 模块的两个版本（语块模式） */
export function parseOralVersions(body) {
  const v1Match = body.match(
    /###\s*版本一[：:][^\n]*\n([\s\S]*?)(?=###\s*版本二[：:]|$)/i
  )
  const v2Match = body.match(/###\s*版本二[：:][^\n]*\n([\s\S]*)/i)

  return {
    intro: body.split(/###\s*版本一[：:]/i)[0]?.trim() || '',
    version1: v1Match ? v1Match[1].trim() : '',
    version2: v2Match ? v2Match[1].trim() : '',
  }
}

/**
 * 从一段文本中提取首个看起来像英文句子/短语的内容（用于复制）。
 */
export function extractFirstEnglishLine(text) {
  if (!text) return ''
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^[-*•\d.)\]]+\s*/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)

  for (const line of lines) {
    // 跳过明显中文主导的行
    const latin = (line.match(/[A-Za-z]/g) || []).length
    const cjk = (line.match(/[\u4e00-\u9fff]/g) || []).length
    if (latin >= 2 && latin > cjk) {
      // 去掉「例句：」等前缀
      return line.replace(/^(例句|英文|搭配|句型)[：:]\s*/i, '').trim()
    }
  }
  return ''
}

/** 将列表型模块拆成独立条目（搭配 / 口语例句） */
export function splitListItems(body) {
  if (!body?.trim()) return []

  const parts = body
    .split(/\n(?=(?:\d+[\.、．)]\s+|[-*•]\s+))/g)
    .map((p) => p.trim())
    .filter(Boolean)

  if (parts.length <= 1) {
    // 尝试按空行分段
    const blocks = body
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
    return blocks.length > 1 ? blocks : [body.trim()]
  }

  return parts
}

/** 解析词汇模式第 6 模块中的推荐句型 */
export function parseRecommendedPattern(body) {
  const patternMatch = body.match(
    /\*\*推荐句型：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*使用示例：\*\*|$)/i
  )
  const exampleMatch = body.match(
    /\*\*使用示例：\*\*\s*\n+([\s\S]*?)$/i
  )

  let tips = body
  if (patternMatch) {
    tips = body.slice(0, body.search(/\*\*推荐句型：\*\*/i)).trim()
  }

  const pattern = patternMatch?.[1]?.trim() || ''
  const exampleBlock = exampleMatch?.[1]?.trim() || ''
  const exampleLines = exampleBlock
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  let exampleEn = ''
  let exampleZh = ''
  for (const line of exampleLines) {
    const latin = (line.match(/[A-Za-z]/g) || []).length
    const cjk = (line.match(/[\u4e00-\u9fff]/g) || []).length
    if (!exampleEn && latin > cjk) exampleEn = line
    else if (exampleEn && !exampleZh && cjk > 0) exampleZh = line
  }

  return { tips, pattern, exampleEn, exampleZh }
}

/** 提取「**英文表达：**」后的英文内容 */
export function extractLabeledEnglish(body) {
  if (!body) return ''
  const match = body.match(
    /\*\*英文表达：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*[^*]+：\*\*|\n\s*###|\n\s*##|$)/i
  )
  if (match) return stripWrappingQuotes(match[1])
  return stripWrappingQuotes(extractFirstEnglishLine(body))
}

/** 解析中文转口语第 3 模块三种语气 */
export function parseToneVersions(body) {
  const daily = body.match(
    /###\s*自然日常版[^\n]*\n([\s\S]*?)(?=###\s*随性口语版|###\s*礼貌稳妥版|$)/i
  )
  const casual = body.match(
    /###\s*随性口语版[^\n]*\n([\s\S]*?)(?=###\s*礼貌稳妥版|$)/i
  )
  const polite = body.match(/###\s*礼貌稳妥版[^\n]*\n([\s\S]*)$/i)

  return {
    daily: daily?.[1]?.trim() || '',
    casual: casual?.[1]?.trim() || '',
    polite: polite?.[1]?.trim() || '',
  }
}

/** 解析中文转口语第 6 模块句型卡片 */
export function parsePatternCards(body) {
  if (!body?.trim()) return []

  const chunks = body
    .split(/(?=\*\*句型：\*\*)/i)
    .map((c) => c.trim())
    .filter(Boolean)

  if (chunks.length === 0) return []

  return chunks.map((chunk) => {
    const pattern =
      chunk.match(/\*\*句型：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*|$)/i)?.[1]?.trim() ||
      ''
    const meaning =
      chunk
        .match(/\*\*中文意思：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*|$)/i)?.[1]
        ?.trim() || ''
    const example =
      chunk
        .match(/\*\*使用示例：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*|$)/i)?.[1]
        ?.trim() || ''
    const translation =
      chunk
        .match(/\*\*中文翻译：\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*|$)/i)?.[1]
        ?.trim() || ''

    return { pattern, meaning, example, translation, raw: chunk }
  }).filter((c) => c.pattern || c.raw)
}

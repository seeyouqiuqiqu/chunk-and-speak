const STREAM_ERROR_MARK = '[STREAM_ERROR]'

function getApiBase() {
  const configured = import.meta.env?.VITE_API_BASE_URL?.replace(/\/$/, '')
  return configured || ''
}

/**
 * 流式解析文本。
 * @param {string} text
 * @param {{
 *   mode?: string,
 *   signal?: AbortSignal,
 *   onChunk?: (chunk: string) => void,
 *   onMode?: (mode: string) => void
 * }} options
 */
export async function parseTextStream(
  text,
  { mode = 'auto', signal, onChunk, onMode } = {}
) {
  const base = getApiBase()
  let response

  try {
    response = await fetch(`${base}/api/parse`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, mode }),
      signal,
    })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    const error = new Error('网络连接失败，请稍后重试')
    error.code = 'NETWORK'
    throw error
  }

  if (!response.ok) {
    let message = '解析服务暂时不可用，请检查服务配置'
    try {
      const data = await response.json()
      if (data?.error) message = data.error
    } catch {
      // ignore
    }

    const error = new Error(message)
    error.status = response.status
    if (response.status === 429) error.code = 'RATE_LIMIT'
    if (response.status === 504) error.code = 'TIMEOUT'
    throw error
  }

  const headerMode = response.headers.get('X-Parse-Mode')
  if (headerMode) onMode?.(headerMode)

  if (!response.body) {
    throw new Error('解析服务暂时不可用，请检查服务配置')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let full = ''
  let pending = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      pending += decoder.decode()
      break
    }

    const chunk = decoder.decode(value, { stream: true })
    if (!chunk) continue

    // 流中错误标记：不写入正文
    pending += chunk
    if (pending.includes(STREAM_ERROR_MARK)) {
      const combined = full + pending
      const idx = combined.indexOf(STREAM_ERROR_MARK)
      const safe = combined.slice(0, idx)
      const errMsg =
        combined.slice(idx + STREAM_ERROR_MARK.length).trim() ||
        '解析过程中发生错误，请重试。'
      if (safe.length > full.length) {
        onChunk?.(safe.slice(full.length))
      }
      const error = new Error(errMsg)
      error.code = 'STREAM_ERROR'
      error.partial = safe
      throw error
    }

    // 仅保留可能属于错误标记的尾部，避免标记横跨网络分片时泄漏到正文。
    let keep = Math.min(STREAM_ERROR_MARK.length - 1, pending.length)
    while (keep && !STREAM_ERROR_MARK.startsWith(pending.slice(-keep))) keep--
    const ready = keep ? pending.slice(0, -keep) : pending
    pending = keep ? pending.slice(-keep) : ''
    full += ready
    if (ready) onChunk?.(ready)
  }

  full += pending
  if (pending) onChunk?.(pending)
  return full
}

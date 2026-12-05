import { Router } from 'express'
import { requestModel, rateLimitMessage } from '../modelRequest.js'
import { getPromptsForText } from '../prompts.js'
import {
  containsChinese,
  detectParseMode,
  hasMeaningfulContent,
} from '../wordUtils.js'

const router = Router()

const MAX_CHARS = 10000

function getUpstreamErrorStatus(status) {
  if (status === 429) return 429
  if (status === 401 || status === 403) return 502
  if (status >= 500) return 502
  return 502
}

function validationErrorForMode(mode, requestedMode) {
  if (requestedMode === 'chinese_to_english' || mode === 'chinese_to_english') {
    return '请输入需要转换的中文内容'
  }
  if (requestedMode === 'english') {
    return '请输入有效的英文单词、短语或句子'
  }
  return '请输入有效的英文单词、短语、句子，或想表达的中文'
}

router.post('/', async (req, res) => {
  const { text, mode: requestedModeRaw } = req.body ?? {}
  const requestedMode = (requestedModeRaw || 'auto').toString().trim() || 'auto'

  if (typeof text !== 'string') {
    return res.status(400).json({ error: '请输入需要解析的内容' })
  }

  const trimmed = text.trim()
  if (!trimmed || !hasMeaningfulContent(trimmed)) {
    const msg =
      requestedMode === 'chinese_to_english'
        ? '请输入需要转换的中文内容'
        : '请输入需要解析的内容'
    return res.status(400).json({ error: msg })
  }

  if (trimmed.length > MAX_CHARS) {
    return res.status(400).json({ error: '输入内容过长，请缩短后重试' })
  }

  let mode
  try {
    mode = detectParseMode(trimmed, requestedMode)
  } catch {
    return res.status(400).json({ error: '不支持的解析模式' })
  }

  if (mode === 'invalid') {
    return res.status(400).json({
      error: validationErrorForMode(mode, requestedMode),
    })
  }

  // 英文解析模式下输入以中文为主时仍可继续，但不进入中文 Prompt
  if (
    requestedMode === 'english' &&
    containsChinese(trimmed) &&
    mode !== 'chinese_to_english'
  ) {
    // 仅记录，不拦截；前端已提示用户
  }

  const { systemPrompt, userPrompt } = getPromptsForText(trimmed, requestedMode)

  const baseURL = process.env.AI_BASE_URL?.replace(/\/$/, '')
  const apiKey = process.env.AI_API_KEY
  const model = process.env.AI_MODEL
  const timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS) || 15000

  if (!baseURL || !apiKey || !model) {
    return res.status(500).json({ error: '解析服务暂时不可用，请检查服务配置' })
  }

  const upstreamController = new AbortController()
  let firstByteTimer = setTimeout(() => {
    upstreamController.abort('first_byte_timeout')
  }, timeoutMs)

  const onClientClose = () => {
    if (res.writableEnded) return
    clearTimeout(firstByteTimer)
    upstreamController.abort('client_closed')
  }
  res.on('close', onClientClose)

  try {
    const upstream = await requestModel(`${baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        stream: true,
        // GLM-4.7 系列默认开启 Thinking；本工具需要直接输出正文，
        // 关闭后首包更快，也避免 reasoning_content 造成空窗。
        thinking: { type: 'disabled' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: upstreamController.signal,
    })

    if (!upstream.ok) {
      clearTimeout(firstByteTimer)
      res.off('close', onClientClose)
      const status = getUpstreamErrorStatus(upstream.status)
      let upstreamDetail = ''
      try {
        upstreamDetail = (await upstream.text()).slice(0, 500)
      } catch {
        // ignore
      }
      if (upstreamDetail) {
        const redacted = apiKey ? upstreamDetail.split(apiKey).join('[REDACTED]') : upstreamDetail
        console.error(`[parse] upstream ${upstream.status}: ${redacted}`)
      } else {
        console.error(`[parse] upstream ${upstream.status}`)
      }
      if (upstream.status === 429) {
        return res.status(429).json({ error: rateLimitMessage(upstreamDetail) })
      }
      if (upstream.status === 401 || upstream.status === 403) {
        return res.status(status).json({
          error: '模型服务鉴权失败，请检查 server/.env 中的 AI_API_KEY',
        })
      }
      if (upstream.status === 404) {
        return res.status(status).json({
          error: '模型或接口地址不可用，请检查 AI_MODEL 与 AI_BASE_URL',
        })
      }
      return res.status(status).json({ error: '解析服务暂时不可用，请检查服务配置' })
    }

    const reader = upstream.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let sentFirstByte = false
    let finished = false

    const consumeLine = (line) => {
      const trimmedLine = line.trim()
      if (!trimmedLine.startsWith('data:')) return
      const data = trimmedLine.slice(5).trim()
      if (!data) return
      if (data === '[DONE]') { finished = true; return }
      let parsed
      try { parsed = JSON.parse(data) } catch { return }
      if (parsed.error) throw new Error('upstream_stream_error')
      const content = parsed.choices?.[0]?.delta?.content
      if (content) {
        if (!sentFirstByte) {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.setHeader('Cache-Control', 'no-cache')
          res.setHeader('Connection', 'keep-alive')
          res.setHeader('X-Accel-Buffering', 'no')
          res.setHeader('X-Parse-Mode', mode)
          res.setHeader('Access-Control-Expose-Headers', 'X-Parse-Mode')
        }
        sentFirstByte = true
        clearTimeout(firstByteTimer)
        // 生成中停滞也须可超时退出；心跳与空 delta 不算有效内容。
        firstByteTimer = setTimeout(() => upstreamController.abort('stream_timeout'), timeoutMs)
        res.write(content)
      }
    }

    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        buffer += decoder.decode()
        if (buffer) consumeLine(buffer)
        break
      }

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        consumeLine(line)
        if (finished) break
      }
      if (finished) {
        await reader.cancel()
        break
      }
    }

    if (!sentFirstByte) throw new Error('upstream_empty_response')
    res.end()
  } catch (err) {
    clearTimeout(firstByteTimer)

    const aborted = err?.name === 'AbortError' || upstreamController.signal.aborted
    if (aborted) {
      const reason = upstreamController.signal.reason
      if (reason === 'client_closed' || req.aborted) {
        return
      }
      if (!res.headersSent) {
        return res.status(504).json({ error: '解析超时，请检查网络或重试' })
      }
      try {
        res.write('\n\n[STREAM_ERROR]解析超时，请检查网络或重试')
        res.end()
      } catch {
        // ignore
      }
      return
    }

    console.error('[parse] upstream error:', err?.message || err)
    if (!res.headersSent) {
      return res.status(502).json({ error: '解析服务暂时不可用，请检查服务配置' })
    }
    try {
      res.write('\n\n[STREAM_ERROR]解析过程中发生错误，请重试。')
      res.end()
    } catch {
      // ignore
    }
  } finally {
    clearTimeout(firstByteTimer)
    res.off('close', onClientClose)
  }
})

export default router

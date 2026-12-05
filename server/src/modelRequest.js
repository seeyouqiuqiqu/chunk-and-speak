import { setTimeout as delay } from 'node:timers/promises'

// Retry only rejected requests, before any generated content reaches the client.
export async function requestModel(url, options, { retries = 2, backoffMs = 800 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, options)
    if (response.status !== 429 || attempt >= retries) return response
    let code
    try { code = String((await response.clone().json()).error?.code || '') } catch { /* generic rate limit */ }
    // Billing/quota/access problems cannot be fixed by retrying.
    if (code && !['1302', '1305'].includes(code)) return response
    const retryAfter = response.headers.get('retry-after')
    const seconds = Number(retryAfter)
    const serverWait = retryAfter ? (Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now()) : 0
    // Do not retry before a long provider cooldown or exceed the first-byte budget.
    if (serverWait > 5000) return response
    await response.body?.cancel()
    await delay(Math.max(0, Number.isFinite(serverWait) ? serverWait : 0, backoffMs * 2 ** attempt), undefined, { signal: options.signal })
  }
}

export function rateLimitMessage(detail) {
  let code
  try { code = String(JSON.parse(detail).error?.code || '') } catch { /* generic response */ }
  if (code === '1113') return '模型服务账户余额不足，请检查智谱账户余额或更换可用模型配置'
  if (code === '1305') return '模型服务当前拥堵，自动重试后仍不可用，请稍后重试或更换模型'
  if (code === '1302') return '模型调用频率达到限制，自动重试后仍受限，请稍后再试'
  if (['1308','1310','1316'].includes(code)) return '模型服务使用额度已达上限，请等待额度重置或检查账户配额'
  if (['1309','1311','1313','1314','1315'].includes(code)) return '模型服务账户或套餐限制，请检查账户状态、模型权限及密钥类型'
  return '模型服务请求受限，自动重试后仍不可用，请稍后重试'
}

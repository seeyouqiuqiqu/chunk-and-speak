// 本地上游协议替身：不代表真实模型生成验收。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import router from '../src/routes/parse.js'
const realFetch = globalThis.fetch
const enc = new TextEncoder()
function sse(chunks, stall = false) {
  return new Response(new ReadableStream({ start(c) {
    for (const chunk of chunks) c.enqueue(enc.encode(chunk))
    if (!stall) c.close()
  }}))
}
async function run(upstream, check) {
  process.env.AI_BASE_URL = 'http://upstream.test'
  process.env.AI_API_KEY = 'protocol-test-only'
  process.env.AI_MODEL = 'protocol-test-only'
  process.env.REQUEST_TIMEOUT_MS = '80'
  globalThis.fetch = (url, options) => {
    if (String(url).startsWith('http://upstream.test')) return upstream(options)
    return realFetch(url, options)
  }
  const app = express(); app.use(express.json()); app.use('/api/parse', router)
  const server = app.listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r))
  try {
    const res = await realFetch(`http://127.0.0.1:${server.address().port}/api/parse`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:'actually'})
    })
    await check(res)
  } finally { globalThis.fetch = realFetch; server.closeAllConnections(); await new Promise(r => server.close(r)) }
}
test('SSE 跨分片及末尾无换行仍完整返回中文', async () => {
  await run(() => sse(['data: {"choices":[{"delta":{"con','tent":"中文"}}]}\n\n','data: {"choices":[{"delta":{"content":"完成"}}]}']), async r => {
    assert.equal(r.status,200); assert.equal(await r.text(),'中文完成')
  })
})
test('空流返回 502，不返回空成功', async () => {
  await run(() => sse(['data: [DONE]\n\n']), async r => { assert.equal(r.status,502); assert.match(r.headers.get('content-type'),/application\/json/) })
})
test('上游 error 帧返回 502', async () => {
  await run(() => sse(['data: {"error":{"message":"failed"}}\n\n']), async r => { assert.equal(r.status,502); assert.match(r.headers.get('content-type'),/application\/json/) })
})
test('首个有效内容超时返回 504；role 帧不会清除定时器', async () => {
  await run(({signal}) => new Response(new ReadableStream({start(c) {
    c.enqueue(enc.encode('data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n'))
    signal.addEventListener('abort',() => c.error(new DOMException('aborted','AbortError')))
  }})), async r => {assert.equal(r.status,504); assert.match((await r.json()).error,/超时/)})
})
test('输出正文后错误仍明确标记，不当作成功文本', async () => {
  await run(() => sse(['data: {"choices":[{"delta":{"content":"partial"}}]}\n\n','data: {"error":{"message":"failed"}}\n\n']), async r => assert.match(await r.text(),/partial\n\n\[STREAM_ERROR\]/))
})

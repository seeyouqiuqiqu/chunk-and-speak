import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseTextStream } from '../src/services/parseApi.js'
const enc = new TextEncoder()
async function withStream(chunks, fn) {
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response(new ReadableStream({start(c) {
    for (const chunk of chunks) c.enqueue(enc.encode(chunk)); c.close()
  }}))
  try {await fn()} finally {globalThis.fetch = original}
}
test('错误标记在每个可能分界处分片均抛出且不泄漏正文', async () => {
  const mark = '[STREAM_ERROR]'
  for (let i=1;i<mark.length;i++) {
    await withStream(['正文',mark.slice(0,i),mark.slice(i)+'失败'],async () => {
      let shown = ''
      await assert.rejects(parseTextStream('hello',{onChunk:c => shown += c}), e => e.code==='STREAM_ERROR' && e.partial==='正文')
      assert.equal(shown,'正文')
    })
  }
})
test('正文中的方括号与未完成标记前缀完整保留', async () => {
  await withStream(['hello [','x] [STR'], async () => assert.equal(await parseTextStream('hello'),'hello [x] [STR'))
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requestModel, rateLimitMessage } from '../src/modelRequest.js'
const limited = (code, headers) => new Response(JSON.stringify({error:{code}}),{status:429,headers})
async function mocked(fn, check) {
 const original = globalThis.fetch
 globalThis.fetch = fn
 try {await check()} finally {globalThis.fetch = original}
}
test('模型拥堵重试后返回原始流', async () => {
 let calls=0
 await mocked(async () => ++calls < 3 ? limited('1305') : new Response('stream'),async () => {
  assert.equal(await (await requestModel('test',{}, {backoffMs:0})).text(),'stream');assert.equal(calls,3)
 })
})
test('持续拥堵最多请求三次', async () => {
 let calls=0
 await mocked(async () => {calls++;return limited('1305')},async () => {
  assert.equal((await requestModel('test',{}, {backoffMs:0})).status,429);assert.equal(calls,3)
 })
})
test('欠费和长 Retry-After 不重试', async () => {
 for (const response of [() => limited('1113'), () => limited('1302',{'Retry-After':'60'})]) {
  let calls=0
  await mocked(async () => {calls++;return response()},async () => {await requestModel('test',{});assert.equal(calls,1)})
 }
 assert.match(rateLimitMessage('{"error":{"code":"1113"}}'),/余额不足/)
 assert.match(rateLimitMessage('{"error":{"code":"1305"}}'),/拥堵/)
})
test('重试等待中取消会立即终止', async () => {
 const controller = new AbortController();let calls=0
 await mocked(async () => {calls++;controller.abort();return limited('1305')},async () => {
  await assert.rejects(requestModel('test',{signal:controller.signal}),{name:'AbortError'});assert.equal(calls,1)
 })
})

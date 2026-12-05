import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import express from 'express'
import { notebookRouter } from '../src/notebook.js'
import { auth } from '../src/auth.js'
import { scryptSync } from 'node:crypto'
test('认证、原样快照、并发去重、重启、删除、失败重试', async () => {
  const dir = await mkdtemp(path.join(tmpdir(),'notebook-test-'))
  const config = {hash:`salt:${scryptSync('test-password','salt',64).toString('hex')}`,secret:'test-secret',secure:false}
  let server, base, cookie
  async function start() {
    const app = express(); app.use(express.json())
    const identity = auth(config)
    app.use('/auth', identity.router);app.use('/notes',identity.guard,notebookRouter(dir))
    app.post('/parse',identity.guard,(_req,res) => res.json({ok:true}))
    app.use((err,req,res,next) => res.status(500).json({error:'write failed'}))
    server = app.listen(0,'127.0.0.1'); await new Promise(r => server.once('listening',r));base = `http://127.0.0.1:${server.address().port}`
  }
  async function stop() {server.closeAllConnections();await new Promise(r => server.close(r))}
  async function request(url,method='GET',body,authenticated=true) {return fetch(base+url,{method,headers:{'Content-Type':'application/json',...(authenticated ? {Cookie:cookie} : {})},body:body?JSON.stringify(body):undefined})}
  try {
    await start()
    assert.equal((await request('/notes','GET',null,false)).status,401)
    assert.equal((await request('/parse','POST',{},false)).status,401)
    assert.equal((await request('/auth/login','POST',{password:'bad'},false)).status,401)
    const login = await request('/auth/login','POST',{password:'test-password'},false);cookie=login.headers.get('set-cookie').split(';')[0]
    const row = {id:crypto.randomUUID(),input:' 原始中文\nactually ',mode:'auto',resolvedMode:'chunk',output:'# 完整\n\n|a|b|\n|--|--|\n|你好|world|'}
    const responses = await Promise.all(Array.from({length:8},() => request('/notes','POST',row)))
    assert.equal(responses.filter(r=>r.status===201).length,1)
    assert.equal((await (await request('/notes')).json()).length,1)
    let saved = await (await request('/notes/'+row.id)).json()
    for (const key of Object.keys(row)) assert.equal(saved[key],row[key])
    await stop();await start()
    assert.deepEqual(await (await request('/notes/'+row.id)).json(),saved)
    assert.equal((await request('/notes','POST',{...row,output:'different'})).status,409)
    assert.equal((await request('/notes/'+row.id,'DELETE')).status,204)
    assert.equal((await (await request('/notes')).json()).length,0)
    assert.equal((await request('/notes','POST',row)).status,409)
    await stop();await start()
    assert.equal((await request('/notes/'+row.id)).status,404)
    // Make atomic replacement fail, restore file, retry same ID.
    await writeFile(path.join(dir,'notebook.json.tmp'),'blocked')
    const { mkdir, unlink } = await import('node:fs/promises')
    await unlink(path.join(dir,'notebook.json.tmp'));await mkdir(path.join(dir,'notebook.json.tmp'))
    const retry = {...row,id:crypto.randomUUID()}
    assert.equal((await request('/notes','POST',retry)).status,500)
    await rm(path.join(dir,'notebook.json.tmp'),{recursive:true})
    assert.equal((await request('/notes','POST',retry)).status,201)
    assert.equal((await request('/notes','POST',retry)).status,200)
    assert.equal((await (await request('/notes')).json()).length,1)
    await request('/auth/logout','POST')
  } finally {if(server?.listening) await stop();await rm(dir,{recursive:true,force:true})}
})

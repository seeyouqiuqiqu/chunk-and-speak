import fs from 'node:fs/promises'
import path from 'node:path'
import { Router } from 'express'

// One process owns this store. Atomic replacement + fsync; volume must survive deployments.
export function notebookRouter(directory) {
  const router = Router()
  const file = path.join(directory, 'notebook.json')
  let queue = Promise.resolve()
  async function read() {
    try { return JSON.parse(await fs.readFile(file, 'utf8')) }
    catch (e) { if (e.code === 'ENOENT') return {}; throw e }
  }
  async function write(data) {
    await fs.mkdir(directory, { recursive: true, mode: 0o700 })
    const temporary = file + '.tmp'
    const handle = await fs.open(temporary, 'w', 0o600)
    try { await handle.writeFile(JSON.stringify(data)); await handle.sync() } finally { await handle.close() }
    await fs.rename(temporary, file)
    const dir = await fs.open(directory, 'r')
    try { await dir.sync() } finally { await dir.close() }
  }
  const action = (fn) => (req, res, next) => {
    const task = queue.then(() => fn(req, res))
    queue = task.catch(() => {})
    task.catch(next)
  }
  router.get('/', action(async (_req, res) => {
    const data = await read()
    res.json(Object.values(data).filter(x => !x.deleted).sort((a,b) => b.savedAt.localeCompare(a.savedAt)).map(({output, ...row}) => row))
  }))
  router.get('/:id', action(async (req,res) => {
    const row = (await read())[req.params.id]
    if (!row || row.deleted) return res.status(404).json({error:'记录不存在'})
    res.json(row)
  }))
  router.post('/', action(async (req,res) => {
    const { id, input, mode, resolvedMode, output } = req.body || {}
    if (!/^[a-f0-9-]{36}$/i.test(id || '') || typeof input !== 'string' || !input.trim() || input.length > 10000 || typeof output !== 'string' || !output.trim() || output.length > 500000 || !['auto','english','chinese_to_english','vocabulary','chunk'].includes(mode) || !['vocabulary','chunk','chinese_to_english'].includes(resolvedMode)) return res.status(400).json({error:'笔记内容无效或过长'})
    const data = await read()
    if (Object.hasOwn(data,id)) {
      const old = data[id]
      if (old.deleted) return res.status(409).json({error:'这条记录已删除，请重新生成后保存'})
      if (old.input !== input || old.mode !== mode || old.output !== output || old.resolvedMode !== resolvedMode) return res.status(409).json({error:'保存标识冲突'})
      return res.json(old)
    }
    const row = {id,input,mode,resolvedMode,output,savedAt:new Date().toISOString()}
    data[id] = row
    await write(data)
    res.status(201).json(row)
  }))
  router.delete('/:id', action(async (req,res) => {
    const data = await read()
    if (Object.hasOwn(data,req.params.id)) {
      // Tombstone prevents a delayed retry resurrecting a deleted snapshot.
      data[req.params.id] = {id:req.params.id,deleted:true}
      await write(data)
    }
    res.status(204).end()
  }))
  return router
}

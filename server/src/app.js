import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { auth } from './auth.js'
import { notebookRouter } from './notebook.js'
import parseRouter from './routes/parse.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const required = ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'AUTH_PASSWORD_HASH', 'SESSION_SECRET']
const missing = required.filter((key) => !process.env[key]?.trim())
if (missing.length) {
  console.error(`缺少必要环境变量: ${missing.join(', ')}`)
  console.error('请复制 server/.env.example 为 server/.env 并填写配置后重试。')
  process.exit(1)
}

if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(process.env.AUTH_PASSWORD_HASH) || process.env.SESSION_SECRET.length < 32) throw new Error('登录配置无效，请运行 node server/scripts/setup-auth.js')
const app = express()
const PORT = Number(process.env.PORT) || 3001
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
)

app.use(express.json({ limit: '2mb' }))
app.use('/api', (req,res,next) => {
  res.setHeader('Cache-Control','no-store')
  if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers.origin && ![CLIENT_ORIGIN, process.env.APP_ORIGIN].filter(Boolean).includes(req.headers.origin)) return res.status(403).json({error:'请求来源不允许'})
  next()
})
const identity = auth({hash:process.env.AUTH_PASSWORD_HASH, secret:process.env.SESSION_SECRET, secure:process.env.NODE_ENV === 'production'})
app.use('/api/auth', identity.router)
app.use('/api/notes', identity.guard, notebookRouter(process.env.DATA_DIR || path.resolve(__dirname,'../data')))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.use('/api/parse', identity.guard, parseRouter)
app.use(express.static(path.resolve(__dirname,'../../client/dist')))

app.use((err, _req, res, _next) => {
  console.error('[server]', err?.message || err)
  if (!res.headersSent) {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: '请求内容必须为有效 JSON' })
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: '输入内容过长，请缩短后重试' })
    }
    res.status(500).json({ error: '解析服务暂时不可用，请检查服务配置' })
  }
})

app.listen(PORT, () => {
  console.log(`PhraseCraft API 运行在 http://localhost:${PORT}`)
})

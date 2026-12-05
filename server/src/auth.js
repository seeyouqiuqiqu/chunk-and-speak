import { Router } from 'express'
import { scryptSync, timingSafeEqual, createHmac } from 'node:crypto'
export function auth(config) {
  const router = Router()
  const sign = value => createHmac('sha256', config.secret + config.hash).update(value).digest('base64url')
  const equal = (a,b) => a.length === b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b))
  function valid(req) {
    const token = req.headers.cookie?.split('; ').find(x => x.startsWith('session='))?.slice(8) || ''
    const [expires,signature] = token.split('.')
    return signature && Number(expires) > Date.now() && equal(signature,sign(expires))
  }
  const cookie = (value, age) => `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${config.secure ? '; Secure' : ''}`
  const guard = (req,res,next) => valid(req) ? next() : res.status(401).json({error:'请先登录'})
  const attempts = new Map()
  router.get('/session',(req,res) => res.json({authenticated:!!valid(req)}))
  router.post('/login',(req,res) => {
    const key = req.ip
    const now = Date.now()
    for (const [ip, entry] of attempts) if (entry.until < now) attempts.delete(ip)
    const entry = attempts.get(key) || {count:0,until:now+900000}
    if (entry.count >= 10) return res.status(429).json({error:'尝试过多，请 15 分钟后重试'})
    entry.count++; attempts.set(key,entry)
    const [salt,hash] = config.hash.split(':')
    const password = req.body?.password
    if (typeof password !== 'string' || password.length > 1024 || !equal(scryptSync(password,salt,64).toString('hex'),hash)) return res.status(401).json({error:'登录密码不正确'})
    attempts.delete(key)
    const expires = String(now+7*86400000)
    res.setHeader('Set-Cookie',cookie(`${expires}.${sign(expires)}`,604800))
    res.json({ok:true})
  })
  router.post('/logout',(_req,res) => {res.setHeader('Set-Cookie',cookie('',0));res.json({ok:true})})
  return {router,guard}
}

import { randomBytes, scryptSync } from 'node:crypto'
import fs from 'node:fs/promises'
import readline from 'node:readline/promises'
const rl = readline.createInterface({input:process.stdin,output:process.stdout})
console.log('设置单人登录密码（输入会显示，请在私人终端运行）。')
const password = await rl.question('密码（至少 12 位）：')
rl.close()
if (password.length < 12) throw new Error('密码至少 12 位')
const salt = randomBytes(16).toString('hex')
const file = new URL('../.env',import.meta.url)
let env = await fs.readFile(file,'utf8').catch(e => {if(e.code==='ENOENT') return ''; throw e})
env = env.replace(/^AUTH_PASSWORD_HASH=.*\n?/gm,'').replace(/^SESSION_SECRET=.*\n?/gm,'')
await fs.writeFile(file,`${env}\nAUTH_PASSWORD_HASH=${salt}:${scryptSync(password,salt,64).toString('hex')}\nSESSION_SECRET=${randomBytes(32).toString('hex')}\n`,{mode:0o600})
console.log('已写入 server/.env；重启服务后生效。')

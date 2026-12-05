// Run from the repository root. Calls the configured model; results stay git-ignored.
import { spawn } from 'node:child_process'
import { randomBytes,scryptSync } from 'node:crypto'
import { mkdtemp,writeFile,mkdir,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const data = await mkdtemp(tmpdir()+'/lexical-real-')
const password=randomBytes(24).toString('hex'),salt=randomBytes(16).toString('hex')
const env={...process.env,PORT:process.env.VERIFY_PORT || '3097',DATA_DIR:data,AUTH_PASSWORD_HASH:`${salt}:${scryptSync(password,salt,64).toString('hex')}`,SESSION_SECRET:randomBytes(32).toString('hex'),REQUEST_TIMEOUT_MS:'60000'}
let child
async function start(){child=spawn(process.execPath,['server/src/app.js'],{env,stdio:['ignore','pipe','pipe']});child.stderr.on('data',d=>process.stderr.write(d));await new Promise((resolve,reject)=>{child.stdout.on('data',d=>{if(String(d).includes('运行在')) resolve()});child.on('exit',c=>reject(new Error('server exit '+c)))})}
async function stop(){const done=new Promise(r=>child.once('exit',r));child.kill();await done}
let cookie=''
async function req(url,method='GET',body,auth=true){return fetch(`http://localhost:${env.PORT}/api${url}`,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined})}
try {
 await start()
 assert.equal((await req('/notes','GET',null,false)).status,401)
 assert.equal((await req('/parse','POST',{text:'actually'},false)).status,401)
 const login=await req('/auth/login','POST',{password},false);assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0]
 const generated=await req('/parse','POST',{text:'actually',mode:'auto'})
 assert.equal(generated.status,200)
 const output=await generated.text();assert.ok(output.length>100);assert.ok(!output.includes('[STREAM_ERROR]'))
 const snapshot={id:crypto.randomUUID(),input:'actually',mode:'auto',resolvedMode:generated.headers.get('x-parse-mode'),output}
 const saves=await Promise.all([req('/notes','POST',snapshot),req('/notes','POST',snapshot)])
 assert.deepEqual(saves.map(r=>r.status).sort(),[200,201])
 const saved=await(await req('/notes/'+snapshot.id)).json();assert.equal(saved.output,output);assert.equal(saved.input,'actually')
 await stop();await start()
 assert.deepEqual(await(await req('/notes/'+snapshot.id)).json(),saved)
 // New session login, then read same record.
 const fresh=await req('/auth/login','POST',{password},false);cookie=fresh.headers.get('set-cookie').split(';')[0]
 assert.equal((await(await req('/notes/'+snapshot.id)).json()).output,output)
 await req('/notes/'+snapshot.id,'DELETE');assert.equal((await(await req('/notes')).json()).length,0)
 await stop();await start();assert.equal((await req('/notes/'+snapshot.id)).status,404)
 await mkdir('verification-runs/latest',{recursive:true})
 await writeFile('verification-runs/latest/real-result.json',JSON.stringify(saved,null,2))
 console.log(JSON.stringify({realModel:true,outputCharacters:output.length,persistAcrossProcessRestart:true,newSessionRead:true,duplicateSave:true,deleteAcrossRestart:true,unauthorized401:true}))
} finally {if(child?.exitCode===null) await stop();await rm(data,{recursive:true,force:true})}

const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')
const enc=s=>new TextEncoder().encode(s)
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc(s)))
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
async function derive(password,salt){
let key=enc(password)
for(let i=0;i<6;i++)key=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc(salt),iterations:100000,hash:'SHA-256'},await crypto.subtle.importKey('raw',key,'PBKDF2',false,['deriveBits']),256))
return hex(key)}
const publicOps='cycleCreate cycleEdit patch label revoke profile accept decline invite cancel remove changeRole revokeLegacy project create update move delete comment restore oldSnapshot'.split(' ')
export default {async fetch(r,env){
let path=new URL(r.url).pathname
if(['/api/v1','/mcp','/mcp/external'].includes(path))return external(r,env,path)
if(path!='/api'){
let file=assets[path==='/'?'/index.html':path]
return typeof file==='string'?new Response(file,{headers:{'Content-Type':(path.endsWith('js')?'text/javascript':path.endsWith('css')?'text/css':path.endsWith('svg')?'image/svg+xml':'text/html')+'; charset=utf-8','Cache-Control':'no-cache','X-Frame-Options':'DENY'}}):new Response('',{status:404})}
const reply=(o,status=200,cookie)=>Response.json(o,{status,headers:{'Cache-Control':'no-store',...(cookie?{'Set-Cookie':'__Host-orbit='+cookie+'; Path=/; Secure; HttpOnly; SameSite=Strict'}:{})}})
if(r.method!='POST'||!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length'))>180000)return reply({},400)
try{
let j=await r.json(),{op,login,password,name,old,key,remember}=j
let x={...j,sid:await hash(r.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-orbit=([a-f0-9]{64})/)?.[1]||'')}
for(let k of ['password','old','key'])delete x[k]
let stmt=k=>env.DB.prepare(sql[k]).bind(JSON.stringify(x)),one=k=>stmt(k).first()
let deny=()=>reply({},401),bad=()=>reply({},409)
if(op==='issue'||op==='pair'){
if(!await one('me'))return deny()
let token='gp_'+random();x.secret=await hash(token)
let issued=await one(op);if(!issued)return bad()
return reply(op==='issue'?{token,id:issued.id}:{ok:true})}
if(op==='logout'){await one(op);return reply({},200,'; Max-Age=0')}
if(['login','register','password','activate','createUser'].includes(op)){
if(op==='activate'&&(typeof old!=='string'||old===password||old.length>128))return reply({},400)
if(typeof password!=='string'||password.length<8||password.length>128||op!=='password'&&(typeof login!=='string'||!/^[a-zA-Z0-9_.-]{3,32}$/.test(login)))return reply({},400)
x.bucket=await hash((r.headers.get('cf-connecting-ip')||'unknown')+'#'+op)
if(!await one('limit'))return reply({},429)
if(Math.random()<.05)await env.DB.batch(['cleanup','cleanAttempts'].map(k=>env.DB.prepare(sql[k])))
if(op==='register'||op==='createUser'){
if(typeof name!=='string'||!name.trim()||name.length>32)return reply({},400)
x.legacy=key?await hash(key):'';x.salt=random();x.digest=await derive(password,x.salt)
let row=await one(op);if(!row)return bad();if(op==='createUser')return reply(row);x.uid=row.id
}else{
let row=await one(op!=='password'?'lookup':'credentials')
let digest=await derive(op==='password'||op==='activate'?old:password,row?.salt||random())
if(!row||digest!==row.digest)return deny()
x.uid=row.id;x.digest=digest
if(op==='login'&&row.must_change)return reply({mustChange:true})
if(op==='password'||op==='activate'){x.previous=digest;x.salt=random();x.digest=await derive(password,x.salt);let issued=await one(op);if(!issued)return bad()}
}
let t=random();x.newtoken=await hash(t);x.ttl=remember?2592000:43200
if(!await one('session'))return deny()
return reply({ok:true},200,t+(remember?'; Max-Age=2592000':''))}
if(op==='load'){
let ks=['me','spaces','inbox'];if(x.space)ks.push('cycles','labels','keys','members','pending','projects','cursor','legacyMembers',...(x.since==null?['tasks','comments']:['delta','deltaComments']))
if(x.history===true)ks.push('logs','oldHistory');let res=await env.DB.batch(ks.map(stmt))
if(!res[0].results.length)return deny()
for(let i=0;i<ks.length;i++)if(['tasks','delta'].includes(ks[i]))for(let t of res[i].results)t.extra_tags=JSON.parse(t.extra_tags)
return reply(Object.fromEntries(res.map((z,i)=>[ks[i],z.results])))}
if(!publicOps.includes(op))return reply({},400)
if(!['patch','move','create','update','delete','comment','project'].includes(op)&&!await one('me'))return deny()
let result=await one(op);return result?reply(result):bad()
}catch(e){console.error(e.message);return reply({},500)}
}}
async function external(r,env,path){
const res=(o,status=200)=>Response.json(o,{status,headers:{'Cache-Control':'no-store'}})
if(r.method!=='POST')return res({error:'POST JSON required'},405)
if(!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length'))>180000)return res({},400)
try{
let j=await r.json(),mcp=path!='/api/v1',native=path==='/mcp',actor=native?r.headers.get('oai-authenticated-user-id'):null
let rpc=result=>res({jsonrpc:'2.0',id:j.id??null,result})
let answer=(obj,status=200)=>mcp?rpc({content:[{type:'text',text:JSON.stringify(obj)}],isError:status>=400}):res(obj,status)
let name=mcp?j.params?.name:j.op,args=mcp?j.params?.arguments:j
if(mcp){
if(j.method==='server/discover')return rpc({supportedVersions:['2026-07-28'],capabilities:{tools:{}}})
if(j.method==='initialize')return rpc({protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(j.params?.protocolVersion)?j.params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:{name:'ZPlan',version:'3.0'}})
if(j.method?.startsWith('notifications/'))return new Response(null,{status:202})
if(j.method==='ping')return rpc({})
if(j.method==='tools/list')return rpc({tools:native?[...catalog,{name:'connect_zplan',description:'生成 10 分钟配对码，请用户在 ZPlan 账号设置的 API 与 MCP 中确认连接。不要索取用户密码或 API 密钥。',inputSchema:{type:'object',properties:{}}}]:catalog})
if(j.method!=='tools/call')return res({jsonrpc:'2.0',id:j.id??null,error:{code:-32601,message:'Unknown method'}})
}
let identity=actor?'mcp:'+await hash(actor):null
let stmt=(k,x)=>env.DB.prepare(sql[k]).bind(JSON.stringify(x))
if(identity&&name==='connect_zplan'){
let code=random().slice(0,14)
await stmt('code',{identity,code}).first()
return answer({code,instructions:'在 ZPlan 账号设置 → API 与 MCP 中输入此码，10 分钟有效。如已关联，请先撤销原连接。'})}
let token=r.headers.get('Authorization')?.match(/^Bearer (gp_[a-f0-9]{64})$/i)?.[1]
let secret=identity||(token?await hash(token):'')
let grant=secret&&await stmt('grant',{secret}).first()
if(!grant)return answer({error:native?'请先调用 connect_zplan，在 ZPlan 中确认配对':'Bearer token required'},401)
if(!catalog.some(t=>t.name===name))return answer({error:'Unknown tool'},400)
let read=name.startsWith('list_')
if(!read&&grant.scope!=='write')return answer({error:'Read only'},403)
let x={...(name==='create_task'?{note:'',start:'',due:'',s:1,t:0,r:1}:{}),...args,secret,space:grant.space}
let q=stmt('ext_'+name,x)
let result=read?(await q.all()).results:await q.first()
if(name==='list_tasks')for(let t of result)t.extra_tags=JSON.parse(t.extra_tags)
return result?answer(result):answer({error:'Invalid fields, stale revision or insufficient permission'},409)
}catch(e){console.error(e.message);return res({error:'Request failed'},400)}}

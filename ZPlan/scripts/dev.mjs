// Local Worker adapter for Node 24. Never expose this server to the network.
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync,readdirSync,mkdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
for(const name of ['gen','tools','build'])await import('../'+name+'.mjs')
const {default:worker}=await import('../dist/server/index.js')
mkdirSync('.work',{recursive:true})
const db=new DatabaseSync('.work/preview.db')
const migrations=readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()
const v=db.prepare('PRAGMA user_version').get().user_version
if(v>migrations.length)throw Error('Preview database is newer than the code')
for(let i=v;i<migrations.length;i++){
 db.exec('BEGIN;'+readFileSync('drizzle/'+migrations[i],'utf8')+'\nPRAGMA user_version='+(i+1)+';COMMIT;')
}
const DB={
 prepare(sql){
  const query=db.prepare(sql)
  return {bind(value){return {all:()=>({results:query.all({'?1':value})}),first:()=>query.get({'?1':value})}},all:()=>({results:query.all()})}
 },
 batch(items){
  db.exec('BEGIN')
  try{const rows=items.map(item=>item.all());db.exec('COMMIT');return rows}
  catch(err){db.exec('ROLLBACK');throw err}
 }
}
const port=Number(process.env.PORT||8192),host='127.0.0.1:'+port
createServer(async(req,res)=>{
 try{
  if(req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)){res.writeHead(403).end();return}
  const path=new URL(req.url,'http://'+host).pathname
  const asset='web/'+(path==='/'?'index.html':path.slice(1))
  if(/^web\/[\w.-]+\.(html|css|js|svg|txt)$/.test(asset)&&existsSync(asset)){
   const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',txt:'text/plain'}
   res.writeHead(200,{'Content-Type':mime[asset.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store'}).end(readFileSync(asset));return
  }
  if(!['/api','/api/v1','/mcp/external'].includes(path)){res.writeHead(404).end();return}
  let bytes=0,chunks=[]
  for await(const part of req){bytes+=part.length;if(bytes>180000){res.writeHead(413).end();return}chunks.push(part)}
  const headers=new Headers({'content-type':req.headers['content-type']||'',cookie:(req.headers.cookie||'').replace(/gp_preview=/g,'__Host-orbit='),authorization:req.headers.authorization||''})
  const r=await worker.fetch(new Request('http://'+host+path,{method:req.method,headers,body:bytes?Buffer.concat(chunks):undefined}),{DB})
  const out=Object.fromEntries(r.headers)
  if(out['set-cookie'])out['set-cookie']=out['set-cookie'].replace('__Host-orbit=', 'gp_preview=').replace('; Secure;', ';')
  res.writeHead(r.status,out).end(Buffer.from(await r.arrayBuffer()))
 }catch(err){console.error(err.message);res.writeHead(500).end()}
}).listen(port,'127.0.0.1',()=>console.log('ZPlan preview  http://'+host))

import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from './dist/server/index.js'
import {spawn} from 'node:child_process'
const file='/tmp/orbit-'+process.pid+'.db'
function init(db){
db.exec(fs.readFileSync('drizzle/0000_orbit.sql','utf8')+';PRAGMA user_version=1;')
db.prepare("INSERT INTO accounts VALUES(?,'old','owner','X','old')").run(createHash('sha256').update('test-key').digest('hex'))
db.prepare("INSERT INTO boards VALUES('old',1,?,'X')").run(JSON.stringify({projects:['Old'],tasks:[{id:42,p:0,s:1,r:1,t:3,title:'legacy',a:3,comments:['test']}]}))}
let disk=new DatabaseSync(file);init(disk);disk.close()
let child=spawn(process.env.BIN||'./gplan',[],{env:{...process.env,ORBIT_DB:file,ORBIT_ADDR:'127.0.0.1:18095'},stdio:'inherit'})
try{
let db=new DatabaseSync(':memory:');init(db);db.exec(fs.readFileSync('drizzle/0001_members.sql','utf8'))
db.exec(fs.readFileSync('drizzle/0002_gplan.sql','utf8'))
let DB={batch:qs=>qs.map(q=>q.all()),prepare(s){let q=db.prepare(s);return {all:()=>q.all(),bind:v=>({all:()=>({results:q.all({'?1':v})}),first:()=>q.get({'?1':v} )})}}}
db.exec(fs.readFileSync('drizzle/0003_labels.sql','utf8'))
db.exec(fs.readFileSync('drizzle/0004_cycles.sql','utf8'))
db.exec(fs.readFileSync('drizzle/0005_sync.sql','utf8'))
db.exec(fs.readFileSync('drizzle/0006_users.sql','utf8'))
db.exec(fs.readFileSync('drizzle/0007_tags.sql','utf8'))
for(let local of [false,true]){
function client(){let cookie=''
return async(op,args={},status=200)=>{
let r=new Request('http://127.0.0.1:18095/api',{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({op,...args})});let z=local?await fetch(r):await worker.fetch(r,{DB});assert.equal(z.status,status,op+' '+local+' '+z.status);if(z.headers.has('set-cookie'))cookie=z.headers.get('set-cookie').split(';')[0];if(status===200)return z.json()}}
let a=client(),b=client(),c=client(),password='test-only-pass',space='old'
await a('register',{login:'aaa',password,name:'X',key:'test-key'})
await c('register',{login:'ccc',password,name:'C',key:'test-key'},409)
let x=await a('load',{space,history:true});assert.equal(x.comments[0].body,'test');assert.equal(x.tasks[0].assignee_id,null)
await b('register',{login:'bbb',password,name:'B'});let uid=(await b('load')).me[0].id
assert.equal((await b('load',{space})).tasks.length,0)
await a('invite',{space,login:'bbb',role:'view'});await b('accept',{id:(await b('load')).inbox[0].id})
let task={space,project:x.projects[0].id,s:1,t:2,r:1,title:'hello',note:'',due:'',assignee_id:uid}
await b('create',task,409);await a('changeRole',{space,id:uid,role:'edit'})
let {id}=await b('create',task)
await b('move',{space,id,rev:1,s:2});await a('move',{space,id,rev:1,s:3},409)
await b('comment',{space,id,body:'ok'});await b('profile',{name:'new'})
x=await a('load',{space,history:true});assert.equal(x.members[1].name,'new');assert.equal(x.tasks[0].assignee_id,uid)
await a('remove',{space,id:uid});assert.equal((await a('load',{space})).tasks[0].assignee_id,null)
await b('update',{...task,id,rev:3},409)
await a('restore',{space,id,rev:3,log:x.logs[1].id});assert.equal((await a('load',{space})).tasks[0].s,1)
let {token}=await a('issue',{space,label:'QA',scope:'write'})
async function ext(op,args={},status=200,mcp=false){
let req=new Request('http://127.0.0.1:18095/'+(mcp?'mcp/external':'api/v1'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(mcp?{id:1,jsonrpc:'2.0',method:'tools/call',params:{name:op,arguments:args}}:{op,...args})})
let r=local?await fetch(req):await worker.fetch(req,{DB});assert.equal(r.status,status,op);return r.json()}
let lab=await a('label',{space,name:'自定义',color:'#234567'})
assert.equal(lab.id,6)
await a('label',{space,id:6,name:'联调',color:'#abcdef'})
await a('label',{space,id:0,name:'产品规划',color:'#123456'})
await a('label',{space,name:'联调',color:'#123456'},409)
await b('label',{space,name:'未授权',color:'#123456'},409)
let labels=await ext('list_labels')
assert.equal(labels[6].name,'联调');assert.equal(labels[0].name,'产品规划')
let plan={t:6,title:'Schedule',project:task.project,start:'2026-12-21',due:'2026-12-24',days:30}
await ext('create_task',{...plan,due:'2026-12-19'},409)
for(let days of [0,31,1.5])await ext('create_task',{...plan,days},409)
let item=await ext('create_task',plan)
assert.ok(item.id)
let list=await ext('list_tasks',{},200,true)
let first=JSON.parse(list.result.content[0].text)[0]
assert.equal(first.days,30);assert.equal(first.t,6);assert.equal(first.start,plan.start)
await ext('estimate_task',{id:item.id,rev:1,days:1})
await ext('schedule_task',{id:item.id,rev:2,start:'2026-12-25',due:'2026-12-26'})
let project2=await a('project',{space,name:'Another'})
let quick=await a('create',{...task,assignee_id:null,note:'untouched',start:'',days:4})
let edit={space,id:quick.id,rev:1}
await b('patch',{...edit,field:'status',s:3},409)
await a('patch',{...edit,field:'effort',days:31},409)
await a('patch',{...edit,field:'owner',assignee_id:uid},409)
await a('patch',{...edit,field:'dates',start:'2026-12-10',due:'2026-12-09'},409)
for(const [field,change] of Object.entries({title:{title:'Renamed'},project:{project:project2.id},status:{s:2},owner:{assignee_id:x.me[0].id},priority:{r:3},label:{t:6},effort:{days:30},dates:{start:'2026-12-10',due:'2026-12-15'}})){
 let saved=await a('patch',{...edit,field,...change,note:'ignored'})
 assert.equal(saved.rev,++edit.rev)
}
await a('patch',{...edit,rev:1,field:'priority',r:0},409)
let result=(await a('load',{space})).tasks.find(t=>t.id===quick.id)
assert.deepEqual([result.project,result.s,result.assignee_id,result.r,result.t,result.days,result.start,result.due,result.note,result.title],[project2.id,2,x.me[0].id,3,6,30,'2026-12-10','2026-12-15','untouched','Renamed'])
let cycle=await a('cycleCreate',{space,name:'V1',project:project2.id,start:'2026-12-01',due:'2026-12-20'})
await a('cycleEdit',{space,...cycle,name:'V2'})
await a('patch',{...edit,field:'cycle',project:project2.id,cycle_id:cycle.id})
let sub=await a('create',{...task,assignee_id:null,project:project2.id,parent_id:quick.id,cycle_id:cycle.id})
await a('create',{...task,assignee_id:null,parent_id:quick.id},409)
await a('patch',{...edit,rev:edit.rev+1,field:'parent',project:project2.id,parent_id:sub.id},409)
assert.equal((await a('load',{space})).tasks.find(t=>t.id===sub.id).parent_id,quick.id)
await a('delete',{...edit,rev:edit.rev+1})
assert.equal((await a('load',{space})).tasks.find(t=>t.id===sub.id).parent_id,null)
let issued=await a('load',{space})
let snap=await a('load',{space}),since=snap.cursor[0].n
let row=snap.tasks.find(r=>r.id===sub.id)
await a('patch',{space,id:row.id,rev:row.rev,field:'status',s:4})
let log=(await a('load',{space,history:true})).logs.find(l=>l.task===row.id)
assert.equal(JSON.parse(log.snapshot).s,4)
let delta=await a('load',{space,since})
assert.deepEqual(delta.delta.map(r=>[r.id,r.s]),[[row.id,4]])
assert.equal((await a('load',{space,since:delta.cursor[0].n})).delta.length,0)
await a('move',{space,id:row.id,rev:row.rev+1,s:1})
assert.equal((await a('load',{space,since})).delta[0].s,1)
await a('restore',{space,id:row.id,rev:row.rev+2,log:log.id})
let restored=await a('load',{space,since})
assert.equal(restored.delta[0].s,4)
assert.equal(restored.delta[0].cycle_id,cycle.id)
await a('comment',{space,id:row.id,body:'Comment delta'})
let discussion=await a('load',{space,since:restored.cursor[0].n})
assert.equal(discussion.deltaComments.at(-1).body,'Comment delta')
await a('delete',{space,id:row.id,rev:restored.delta[0].rev})
assert.equal((await a('load',{space,since:discussion.cursor[0].n})).delta[0].deleted,1)
let user={space,login:'new.member',name:'小林',password,role:'view'},fresh=client()
await b('createUser',user,409)
await fresh('createUser',user,409)
await a('createUser',{...user,role:'owner'},409)
let added=await a('createUser',user)
await a('createUser',user,409)
let workspace=await a('load',{space})
assert.equal(workspace.me[0].login,'aaa')
assert.equal(workspace.members.find(u=>u.id===added.id).role,'view')
assert.ok((await fresh('login',user)).mustChange)
await fresh('load',{space},401)
await fresh('activate',{...user,old:password},400)
await fresh('activate',{...user,old:password,password:'another-test-pass'})
assert.equal((await fresh('load')).spaces[0].id,space)
await fresh('create',task,409)
await fresh('logout')
await fresh('login',user,401)
await fresh('login',{...user,password:'another-test-pass'})
let multi={...task,assignee_id:null,start:'',extra_tags:[0,6]}
let mid=(await a('create',multi)).id
let initial=await a('load',{space,history:true})
assert.deepEqual(initial.tasks.find(t=>t.id===mid).extra_tags,[0,6])
let savedLog=initial.logs.find(l=>l.task===mid)
for(let extra_tags of [[0,0],[2],[8000],['1'],'abc'])await a('patch',{id:mid,space,field:'label',rev:1,t:2,extra_tags},409)
await a('patch',{id:mid,space,field:'label',rev:1,t:6,extra_tags:[4,3]})
assert.deepEqual((await a('load',{space,since:initial.cursor[0].n})).delta[0].extra_tags,[4,3])
await a('restore',{space,id:mid,rev:2,log:savedLog.id})
assert.deepEqual((await ext('list_tasks',{})).find(t=>t.id===mid).extra_tags,[0,6])
await a('revoke',{id:issued.keys[0].id,space})
await ext('list_tasks',{},401)
token=(await a('issue',{space,label:'Read',scope:'read'})).token
await ext('create_task',plan,403)
await c('login',{login:'aaa',password});await a('password',{password:'next-password',old:password});await c('load',{},401);await a('logout');await a('load',{},401)
console.log(local?'Go passed':'Worker passed')}
}finally{child.kill();fs.rmSync(file,{force:true})}

const $=q=>document.querySelector(q),side=$('aside'),board=$('section'),d=$('dialog'),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>',btn=(k,t,a,c='')=>'<button type=button class="'+c+'" onclick="'+a+'">'+(k?icon(k):'')+t+'</button>',names=[],av=i=>'<span class=face title="'+esc(names[i])+'">'+(i?esc(Array.from(names[i]||'?')[0]):'–')+'</span>', states=['待规划','待处理','进行中','已完成','已取消'],tags=['产品','设计','前端','后端','缺陷','文档'],colors=['#b57214','#9150cf','#2866d6','#078878','#dc495b','#677287'],pri=['低','中','高','紧急']
let data,ctx,space='',role='',me,people=[],current=0,refreshing=false
let p=0,list=false,mine=false,filter={},drag,sort=0
if(innerWidth<=950)side.className='hide'

function go(i,m=false){p=i;mine=m;filter={};if(innerWidth<=950)side.className='hide';render()}
function proj(i){return '<span class=pr style="background:'+['#526ffc','#f19846','#a073e5','#1fac97'][i%4]+'">'+icon(['Box','PanelsTopLeft','Layers'][i%3])+'</span><span class=navtext>'+esc(data.projects[i])+'</span>'}
function render(){if(!role||role==='none')return;indexRelations();
side.innerHTML='<header><img class=logo src=/zplan.svg alt=""><strong>ZPlan</strong>'+btn('PanelLeft','','side.classList.toggle(\'hide\')','push')+'</header><div class=row>'+btn('Plus','新建任务','edit()','outline full')+btn('Search','','filters()','outline')+'</div><div class=sub>工作空间</div>'+btn('Layers','全部任务','go(-1)',p<0&&!mine?'active':'')+btn('CircleUserRound','我的任务','go(-1,true)',mine?'active':'')+btn('CircleCheck','已完成','go(-1);filter.s=3;render()')+'<div class=sep></div><div class="sub row" style="margin-top:8px">项目'+btn('Plus','','project()','push')+'</div>'+data.projects.map((x,i)=>btn('',proj(i),'go('+i+')',p===i?'active':'')).join('')+'<div style="margin-top:auto"></div>'+(role==='view'?'':btn('PencilLine','标签管理','labelDialog()'))+btn('Layers','API 与 MCP','connections()')+btn('Settings2','成员与邀请'+(ctx.inbox.length?' ('+ctx.inbox.length+')':''),'settings()')+'<div class="row sep" style="padding:16px 4px;margin-top:5px">'+av(0)+esc(names[0])+'<small class=push>云端工作区</small></div>'
$('#bar').innerHTML=btn('PanelLeft','','side.classList.toggle(\'hide\')')+'<span class=desktop>项目</span><span class="desktop meta">/</span>'+(p<0?(mine?'我的任务':'全部任务'):proj(p))+'<span class=meta>/</span>任务<span class=push></span>'+btn('',names.slice(1,6).map((_,i)=>av(i+1)).join(''),'settings()','stack')+btn('Plus','新建任务','edit()','primary')
$('.tools').innerHTML='<h1>任务</h1><div class=tabs>'+viewTabs()+'</div><span class=push></span>'+btn('Search','','filters()')+btn('ListFilter','筛选'+(Object.keys(filter).length?' · '+Object.keys(filter).length:''),'filters()','outline')+btn('ArrowUpDown',['排序','截止日期','优先级'][sort],'sorting()','outline')
cycleToolbar();drawTasks()
side.lastElementChild.outerHTML=btn('',av(current)+'<span class=navtext>'+esc(me.name)+'</span><small class=push>账号设置</small>','account()','outline')
side.querySelector('header').insertAdjacentHTML('afterend','<select aria-label="工作区" onchange="switchSpace(this.value)">'+ctx.spaces.map(w=>'<option value="'+esc(w.id)+'" '+(w.id===space?'selected':'')+'>'+esc(w.title)+'</option>').join('')+'</select>')
if(role==='view'){document.querySelectorAll('[onclick^="edit("]:not(article),[onclick="project()"]').forEach(b=>b.remove());document.querySelectorAll('article').forEach(a=>a.draggable=false)}
}

function code(x){return (['PRO','APP','BRD'][x.p]||'P'+x.p)+'-'+x.id}
function modal(title,body,fn,ok='保存',extra=''){
d.innerHTML='<form><div class=row><h2>'+esc(title)+'</h2>'+btn('X','','d.close()','push')+'</div>'+body+'<div class=row>'+extra+'<span class=push></span>'+btn('','取消','d.close()','outline')+'<button class=primary>'+ok+'</button></div></form>'
d.querySelector('form').onsubmit=async e=>{e.preventDefault();let form=e.target,o=Object.fromEntries(new FormData(form));await guarded(form,async()=>{if(await fn(o)===false)return;if(d.contains(form))d.close();render()})};d.showModal()}
function sel(label,k,arr,v,all=false){return '<label>'+label+'<select name="'+k+'">'+(all?'<option value="">全部</option>':'')+arr.map((t,i)=>'<option value="'+i+'" '+(i==v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function filters(){modal('搜索与筛选','<input placeholder="搜索标题、描述或编号" name=q value="'+esc(filter.q||'')+'">'+sel('负责人','a',names,filter.a,true)+sel('状态','s',states,filter.s,true)+sel('标签','t',tags,filter.t,true)+sel('优先级','r',pri,filter.r,true),o=>filter=Object.fromEntries(Object.entries(o).filter(([k,v])=>v!=='')),'应用',btn('','清空','filter={};d.close();render()'))}
function sorting(){modal('列内排序',sel('排序方式','sort',['默认顺序','截止日期从早到晚','优先级从高到低'],sort),o=>sort=+o.sort)}
let timer
function toast(s){clearTimeout(timer);$('#notice').textContent=s;timer=setTimeout(()=>$('#notice').textContent='',3800)}
function errorMsg(e){if(!d.open)return toast(e.message);let box=d.querySelector('.error')||document.createElement('div');box.className='error';box.textContent=e.message;d.append(box);box.scrollIntoView({block:'nearest'})}
window.onunhandledrejection=e=>errorMsg(e.reason)
async function guarded(form,fn){if(form.dataset.busy)return;form.dataset.busy='yes';let b=form.querySelector('button.primary');if(b)b.disabled=true;try{await fn()}catch(e){if(form.closest('#auth'))$('#msg').textContent=e.message;else errorMsg(e)}finally{delete form.dataset.busy;if(b)b.disabled=false}}
async function api(op,fields={}){
if(op!=="load"||fields.since==null)syncEpoch++
let r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,space,op})})
if(!r.ok)throw Error(({400:'请检查输入格式',401:op==='login'?'用户名或密码错误':op==='password'?'当前密码错误':'请重新登录',409:op==='createUser'?'用户名已存在或权限已变化。已有账号请使用邀请。':op==='register'?'用户名已存在，或旧密钥无效、已认领':op==='invite'?'账号不存在、已加入或已有邀请':'数据或权限已变化，请保留草稿并刷新后重试',429:'请求过于频繁，请稍后再试'})[r.status]||'请求失败，请稍后再试')
return r.json()}
function auth(mode='login'){
d.close();side.innerHTML='';board.innerHTML='';$('#bar').innerHTML='';$('.tools').innerHTML='';role='';space=''
let reg=mode!=='login',claim=mode==='claim',title=claim?'认领旧工作区':reg?'注册账号':'登录工作区'
$('#auth').hidden=false
$('#auth').innerHTML='<form><div class=row><img class=logo src=/zplan.svg alt=""><strong>ZPlan</strong></div><img src=landscape.svg alt=""><h1>'+title+'</h1>'+(claim?'<label>原登录密钥<input type=password name=key required placeholder="输入旧版 64 位密钥"></label><small>旧任务保留，预设负责人改为未分配。请设置新账号。</small>':'')+'<label>用户名<input required name=login autocomplete=username pattern="[A-Za-z0-9_.\\-]{3,32}" placeholder="3–32 位字母、数字、点、下划线或短横线"></label>'+(reg?'<label>昵称<input name=name maxlength=32 placeholder="默认使用用户名"></label>':'')+'<label>密码<input required type=password minlength=8 maxlength=128 name=password autocomplete='+(reg?'new-password':'current-password')+' placeholder="至少 8 位"></label>'+(reg?'<label>确认密码<input type=password required name=confirm autocomplete=new-password></label>':'')+'<div class=row><label><input type=checkbox name=remember>记住登录 30 天</label></div><button class=primary>'+title+'</button><div class=row>'+btn('',reg?'返回登录':'注册新账号',reg?"auth()":"auth(\'register\')")+(claim?'':btn('','旧密钥迁移',"auth(\'claim\')",'push'))+'</div><small id=msg></small></form>'
$('#auth form').onsubmit=e=>{e.preventDefault();let f=e.target,o=Object.fromEntries(new FormData(f));guarded(f,async()=>{
if(reg&&o.password!==o.confirm)throw Error('两次密码不一致')
let result=await api(reg?'register':'login',{login:o.login,password:o.password,remember:!!o.remember,name:o.name?.trim()||o.login,key:o.key?.trim()})
if(result.mustChange)return firstPassword(o.login,o.password,!!o.remember)
await loadBoard()})}}
async function loadBoard(history=false){
let requested=space,x=await api('load',{history});if(requested!==space)return
if(!x.spaces.some(w=>w.id===space)){space=x.spaces[0]?.id||'';p=0;mine=false;filter={};if(space)x=await api('load',{history})}
applyBoard(x)}
function applyBoard(x){ctx=x;me=x.me[0];if(x.labels)syncTags(x.labels);$('#auth').hidden=true;$('#auth').innerHTML=''
if(!space){role='none';side.className='hide';side.innerHTML='';board.innerHTML='';$('.tools').innerHTML=btn('','成员与邀请','settings()')+btn('','账号设置','account()');$('#bar').textContent='暂无工作区';return}
if(role==='none'&&innerWidth>950)side.className='';role=x.spaces.find(w=>w.id===space).role;document.body.className=role
people=[null,...x.members];current=people.findIndex(u=>u?.id===me.id)
names.splice(0,names.length,'未分配',...x.members.map(u=>u.name+(x.members.some(v=>u.id!==v.id&&v.name===u.name)?' @'+u.login:'')))
let grouped=new Map(),members=new Map(x.members.map(m=>[m.id,m.name])),ids=new Map(people.map((m,i)=>[m?.id,i])),projects=new Map(x.projects.map((m,i)=>[m.id,i]))
for(let c of x.comments){if(!grouped.has(c.task))grouped.set(c.task,[]);grouped.get(c.task).push((members.get(c.uid)||'历史成员')+' · '+c.body)}
data={projects:x.projects.map(y=>y.name),tasks:x.tasks.map(t=>({...t,p:projects.get(t.project),a:ids.get(t.assignee_id)||0,comments:grouped.get(t.id)||[]}))}
render()}
async function switchSpace(id){space=id;p=0;filter={};mine=false;d.close();await loadBoard()}
async function removeTask(id){if(confirm(childrenOf(taskIndex.get(id)).length?'删除后，子工作项会保留并解除关联。继续？':'删除这条任务？')){await api('delete',{id,rev:data.tasks.find(t=>t.id===id).rev});d.close();if(childrenOf(taskIndex.get(id)).length)await loadBoard();else{let parent=taskIndex.get(id)?.parent_id;data.tasks=data.tasks.filter(t=>t.id!==id);ctx.tasks=ctx.tasks.filter(t=>t.id!==id);repaint([id,parent])}}}
function project(){if(role==='view')return;modal('新建项目','<input required maxlength=60 name=name placeholder="项目名称">',async o=>{let row=await api('project',o);ctx.projects.push({id:row.id,name:o.name.trim()});go(data.projects.push(o.name.trim())-1)},'创建项目')}
function popup(title,body){d.innerHTML='<div class=row><strong>'+esc(title)+'</strong>'+btn('X','','d.close()','push')+'</div><div class=panel>'+body+'</div>';d.showModal()}
function details(id){let x=data.tasks.find(x=>x.id===id);if(x)popup(x.title,'<small>'+esc(names[x.a])+' · '+states[x.s]+'</small><p>'+esc(x.note)+'</p>'+x.comments.map(c=>'<div>'+esc(c)+'</div>').join(''))}
function account(){popup('账号设置','<div>'+esc(me.name)+' · @'+esc(me.login)+'</div>'+btn('PencilLine','修改昵称','profile()','outline')+btn('Settings2','修改密码','passwordForm()','outline')+btn('CircleUserRound','成员与邀请','settings()','outline')+(role==='owner'?btn('Files','任务记录与恢复','logs()','outline')+btn('Files','导出工作区 JSON','exportBoard()','outline'):'')+btn('Layers','API 与 MCP','connections()','outline')+btn('RefreshCw','刷新数据','switchSpace(space)','outline')+btn('X','退出登录','logout()','outline'))}
async function logout(){await api('logout');location.reload()}
function profile(){modal('修改昵称','<label>昵称<input required maxlength=32 name=name value="'+esc(me.name)+'"></label>',async o=>{await api('profile',o);await loadBoard()})}
function passwordForm(){modal('修改密码','<small>保存后其他设备需要重新登录。</small><label>原密码<input required type=password name=old autocomplete=current-password></label><label>新密码<input required minlength=8 maxlength=128 type=password name=password autocomplete=new-password></label><label>确认新密码<input required type=password name=confirm autocomplete=new-password></label>',async o=>{if(o.password!==o.confirm)throw Error('两次密码不一致');await api('password',{old:o.old,password:o.password});toast('密码已修改')})}
const roles={owner:'管理员',edit:'编辑',view:'只读'}
async function settings(refresh=false){
if(refresh)await loadBoard()
let admin=role==='owner'
popup('成员与邀请',ctx.inbox.map(i=>'<div class=row>'+esc(i.title)+' · '+roles[i.role]+btn('','接受',"act('accept',"+i.id+")",'primary')+btn('','拒绝',"act('decline',"+i.id+")")+'</div>').join('')+(admin?'<div class=row>'+btn('Plus','创建用户','newMember()','primary')+btn('','按用户名邀请','invite()','outline')+'</div>':'')+'<small>权限覆盖当前工作区内的所有项目。接受邀请后可在左侧切换工作区。</small>'+(ctx.members||[]).map((u,i)=>'<div class=row>'+av(i+1)+esc(u.name)+' @'+esc(u.login)+'<small>'+roles[u.role]+'</small>'+(admin&&u.role!=='owner'?btn('',u.role==='view'?'改为编辑':'改为只读',"act('changeRole',"+u.id+",'"+(u.role==='view'?'edit':'view')+"')",'push outline')+btn('','移除',"act('remove',"+u.id+")",'danger'):'')+'</div>').join('')+(ctx.pending||[]).map(i=>'<div class=row>@'+esc(i.login)+' · 等待接受'+btn('','撤销',"act('cancel',"+i.id+")",'push')+'</div>').join('')+(ctx.legacyMembers||[]).map((u,i)=>'<div class=row>'+esc(u.name)+' · 尚未迁移'+btn('','撤销旧权限','removeOld('+i+')','push')+'</div>').join('')+btn('RefreshCw','刷新邀请','settings(true)','outline'))}
async function removeOld(i){await act('revokeLegacy',ctx.legacyMembers[i].id)}
async function act(op,id,role){if(['remove','revokeLegacy'].includes(op)&&!confirm('移除该成员并取消任务分配？'))return;let x=await api(op,{id,role});if(op==='accept')return switchSpace(x.space);await settings(true)}
function invite(){modal('邀请已注册用户','<label>用户名<input name=login required maxlength=32></label><label>工作区权限<select name=role><option value=view>只读</option><option value=edit>编辑</option></select></label><small>对方可在「成员与邀请」内接受邀请。</small>',async o=>{await api('invite',o);await settings(true);return false},'发送邀请')}
async function exportBoard(){downloadData(await api('load',{history:true}))}
function downloadData(obj=ctx){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.download='ZPlan-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
async function legacy(rev){downloadData(JSON.parse((await api('oldSnapshot',{rev})).body))}
async function logs(){await loadBoard(true);popup('任务记录与恢复','<small>每个任务保留最近 30 个版本，展示最新 100 条变更。恢复任务不会覆盖评论。</small>'+ctx.logs.map((l,i)=>{let v=JSON.parse(l.snapshot);return '<div><small>'+esc(l.stamp)+' UTC · '+esc(ctx.members.find(m=>m.id===l.actor)?.name||'历史成员')+'</small><div class=row>'+esc(l.action)+' · '+esc(v.title)+' · '+states[v.s]+(!v.deleted?btn('','恢复','restore('+i+')','push outline'):'')+'</div></div>'}).join('')+ctx.oldHistory.map(h=>btn('Files','导出旧版记录 #'+h.rev,'legacy('+h.rev+')','outline')).join(''))}
async function restore(i){if(confirm('恢复这个任务的所选版本？')){let l=ctx.logs[i];await api('restore',{id:l.task,rev:l.rev,log:l.id});d.close();await loadBoard()}}
document.onkeydown=e=>{if(role&&role!=="none"&&!d.open&&(e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();filters()}}
sessionStorage.removeItem('orbitKey')


function drawTasks(ids){
let tasks=data.tasks.filter(x=>(p<0||x.p===p)&&(!mine||x.assignee_id===me.id)&&Object.entries(filter).every(([k,v])=>k==='q'?(x.title+x.note+code(x)).toLowerCase().includes(v.toLowerCase()):k==='cycle_id'?(x.cycle_id||0)==v:k==='t'?tagIds(x).includes(+v):x[k]==v))
let active=tasks.filter(t=>t.s!==4),totals=active.reduce((sum,x)=>sum+(x.hours||0),0),dayTotal=active.reduce((sum,x)=>sum+(x.days||0),0)
let total=tasks.length+' 项 · 预计 '+dayTotal+' 天'+(totals?' · '+Number(totals.toFixed(2))+' 小时':'')
if($('.tools .total'))$('.tools .total').textContent=total;else $('.tools h1').insertAdjacentHTML('afterend','<span class=total>'+total+'</span>')
if(sort)tasks.sort((x,y)=>sort===1?(x.due||'z').localeCompare(y.due||'z'):y.r-x.r)
if(mode>=2)return showPlan(tasks,ids)
if(ids&&board.children.length===5)return updateColumns(tasks,ids)
board.className=list?'list':''
board.innerHTML=states.map(columnHTML).join('')
function columnHTML(st,i){
let ts=tasks.filter(x=>x.s===i)
return '<div class=col ondragover="event.preventDefault();this.classList.add(\'over\')" ondragleave="if(!this.contains(event.relatedTarget))this.classList.remove(\'over\')" ondrop="move('+i+')"><div class=line><span style="display:flex;color:'+['#9198a7','#8490a2','#edac24','#22b486','#8994a5'][i]+'">'+(i===2?'<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" stroke="currentColor" fill="none" stroke-width="2"/><path fill="currentColor" d="M10 4a6 6 0 0 1 0 12Z"/></svg>':icon(['CircleDashed','Circle','','CircleCheck','X'][i]))+'</span><strong>'+st+'</strong><small>'+ts.length+'</small>'+btn('Plus','','edit(0,'+i+')','push')+'</div>'+(ts.length?ts.map(card).join(''):'<div class=blank>'+icon(['Inbox','SquareCheckBig','RefreshCw','CircleCheck','X'][i])+'<span>'+['尚无规划','暂无待处理任务','暂无进行中的任务','暂无已完成任务','暂无已取消任务'][i]+'</span></div>')+btn('Plus','添加任务','edit(0,'+i+')','add')+'</div>'}
}

function newMember(){
 if(role!=='owner')return
 const origin=space
 modal('创建用户','<label>用户名<input name=login required autocomplete=off pattern="[A-Za-z0-9_.\\-]{3,32}" maxlength=32 placeholder="3–32 位字母、数字、点、下划线或短横线"></label><label>昵称<input required name=name maxlength=32 placeholder="显示在负责人列表中"></label><label>初始密码<input type=password name=password minlength=8 maxlength=128 required autocomplete=new-password placeholder="至少 8 位"></label><label>当前工作区权限<select name=role><option value=view>只读</option><option value=edit>编辑</option></select></label><small>账号将直接加入「'+esc(ctx.spaces.find(w=>w.id===space).title)+'」。请私下告知对方用户名和初始密码，首次登录时须修改密码。</small>',async o=>{
  if(!o.name.trim()||origin!==space)throw Error('请检查昵称和工作区')
  await api('createUser',{...o,name:o.name.trim()})
  d.close();toast('已创建用户 @'+o.login)
  await settings(true);return false
 },'创建并加入')
}
function firstPassword(login,old,remember){
 $('#auth').innerHTML='<form><div class=row><img class=logo src=/zplan.svg alt=""><strong>ZPlan</strong></div><h1>设置个人密码</h1><small>@'+esc(login)+' 首次登录，请更换初始密码。</small><label>新密码<input type=password name=password required minlength=8 maxlength=128 autocomplete=new-password></label><label>确认新密码<input type=password name=confirm required maxlength=128 autocomplete=new-password></label><button class=primary>保存并登录</button>'+btn('','返回登录','auth()')+'<small id=msg></small></form>'
 let form=$('#auth form')
 form.onsubmit=e=>{
  e.preventDefault()
  guarded(form,async()=>{
   let {password,confirm}=Object.fromEntries(new FormData(form))
   if(password!==confirm)throw Error('两次密码不一致')
   if(password===old)throw Error('新密码不能与初始密码相同')
   await api('activate',{login,old,password,remember})
   await loadBoard()
  })
 }
}

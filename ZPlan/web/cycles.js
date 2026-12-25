const treeIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="3" width="6" height="6" rx="1.6"/><path d="M6 9v6a2 2 0 0 0 2 2h5"/><rect x="13" y="14" width="7" height="6" rx="1.6"/></svg>'
let childIndex=new Map(),taskIndex=new Map(),cycleIndex=new Map()
function indexRelations(){
 taskIndex=new Map(data.tasks.map(t=>[t.id,t]));cycleIndex=new Map(ctx.cycles.map(c=>[c.id,c]));childIndex=new Map()
 for(let t of data.tasks)if(t.parent_id){
  if(!childIndex.has(t.parent_id))childIndex.set(t.parent_id,[])
  childIndex.get(t.parent_id).push(t)
 }
}
const childrenOf=x=>childIndex.get(x.id)||[]
function descends(t,id){
 let cursor=t
 while(cursor){if(cursor.id===id)return true;cursor=taskIndex.get(cursor.parent_id)}
 return false
}
function relationshipOptions(project,id,cycle,parent){
 const options=(rows,v,key,none)=>'<option value="">'+none+'</option>'+rows.map(r=>'<option value="'+r.id+'" '+(r.id===v?'selected':'')+'>'+esc(r[key])+'</option>').join('')
 return '<label>周期<select name=cycle_id>'+options(ctx.cycles.filter(c=>c.project===project),cycle,'name','未设周期')+'</select></label><label>父工作项<select name=parent_id>'+options(data.tasks.filter(t=>t.project===project&&!descends(t,id)),parent,'title','无父工作项')+'</select></label>'
}
function cycleToolbar(){
 let node=document.createElement('div');node.className='cycleBar'
 let active=cycleIndex.get(Number(filter.cycle_id))
 node.innerHTML=btn('RefreshCw','周期','manageCycles()','cycleOpen')+'<select aria-label="筛选周期"><option value="">全部周期</option><option value="0">未设周期</option>'+ctx.cycles.filter(c=>p<0||c.project===ctx.projects[p].id).map(c=>'<option value="'+c.id+'">'+esc((p<0?data.projects[ctx.projects.findIndex(y=>y.id===c.project)]+' / ':'')+c.name)+'</option>').join('')+'</select>'
 let input=node.querySelector('select');input.value=filter.cycle_id??''
 input.onchange=()=>chooseCycle(input.value)
 if(active)node.insertAdjacentHTML('beforeend','<small>'+active.start+' – '+active.due+'</small>')
 $('.tools .tabs').after(node)
}
function chooseCycle(v){if(v==='')delete filter.cycle_id;else filter.cycle_id=Number(v);d.close();render()}
function manageCycles(){
 let cycles=ctx.cycles.filter(c=>p<0||ctx.projects[p].id===c.project)
 popup('项目周期',(role!=='view'?btn('Plus','新建周期','cycleForm()','primary'):'')+(cycles.length?'':'<small>暂无周期。创建一个有起止日期的迭代后，就能把任务加入其中。</small>')+cycles.map(c=>{
 let rows=data.tasks.filter(x=>x.s!==4&&x.cycle_id===c.id),done=rows.filter(t=>t.s===3).length
 return '<div class=iteration><div class=row><strong>'+esc(c.name)+'</strong><small class=push>'+(today()<c.start?'未开始':today()>c.due?'已结束':'进行中')+'</small></div><small>'+esc(ctx.projects.find(y=>y.id===c.project)?.name)+' · '+c.start+' – '+c.due+'</small><progress max="'+(rows.length||1)+'" value="'+done+'"></progress><div class=row><small>已完成 '+done+' / '+rows.length+'</small><span class=push></span>'+(role!=='view'?btn('PencilLine','修改','cycleForm('+c.id+')'):'')+btn('','查看任务','go('+ctx.projects.findIndex(y=>y.id===c.project)+');chooseCycle('+c.id+')','outline')+'</div></div>'}).join(''))
}
function cycleForm(id,task){
 let c=cycleIndex.get(id),idx=task?task.p:c?ctx.projects.findIndex(r=>r.id===c.project):Math.max(0,p)
 chosen={start:c?.start||today(),due:c?.due||plus(today(),13)};focusDate=null
 modal(c?'修改周期':'新建周期',(task||c?'<small>'+esc(data.projects[idx])+'</small>':sel('所属项目','p',data.projects,idx))+'<label>周期名称<input required maxlength=60 name=name placeholder="例如：第一期迭代" value="'+esc(c?.name||'')+'"></label><div id=dates data-state="1"></div><div class=quick>'+btn('','一周','preset(6)')+btn('','两周','preset(13)')+btn('','四周','preset(27)')+'</div>',async o=>{
 if(!chosen.start||!chosen.due||!o.name.trim())throw Error('请填写名称和起止日期')
 let row=await api(c?'cycleEdit':'cycleCreate',{id:c?.id,rev:c?.rev,project:ctx.projects[o.p??idx].id,name:o.name.trim(),...chosen})
 if(c)Object.assign(c,row);else ctx.cycles.unshift(row)
 render()
 if(task){d.close();await quickSave(task,'cycle',{cycle_id:row.id,project:task.project})}
 else {manageCycles();return false}
 },task?'创建并加入':'保存周期')
 paintDates()
}
function linkMenu(x,key,area,close,commit){
 const ro=role==='view',isCycle=key==='cycle',kids=childrenOf(x)
 if(isCycle){
  let rows=[{id:null,name:'未设周期'},...ctx.cycles.filter(c=>c.project===x.project)]
  area.innerHTML='<div class=qChoices>'+rows.map(c=>'<button type=button aria-pressed="'+(c.id==x.cycle_id)+'">'+icon('RefreshCw')+'<span>'+esc(c.name)+(c.id?'<small>'+c.start+' – '+c.due+'</small>':'')+'</span></button>').join('')+'</div><div class=qManage><button>新建周期</button><button>管理周期</button></div>'
  area.querySelectorAll('.qChoices button').forEach((b,i)=>b.onclick=()=>commit({project:x.project,cycle_id:rows[i].id}))
  area.querySelector('.qManage button').onclick=()=>{close();cycleForm(null,x)}
  area.querySelector('.qManage button:last-child').onclick=()=>{close();manageCycles()}
  return
 }
 const parent=taskIndex.get(x.parent_id)
 area.innerHTML=(parent?'<div class=parentLine><small>父工作项</small><button class=parentName>'+esc(parent.title)+'</button>'+(ro?'':'<button class=unlink>解除关联</button>')+'</div>':'')+
 '<div class=qKids>'+(kids.length?kids.map(t=>'<div><button class=toggle '+(ro?'disabled':'')+' aria-label="切换完成状态">'+stateIcon(t.s)+'</button><button class=kidName>'+esc(t.title)+'</button>'+(!ro?'<button class=detach title="解除关联，保留任务">'+icon('X')+'</button>':'')+'</div>').join(''):'<small>暂无子工作项</small>')+'</div>'+
 (ro?'':'<form class=addKid><input required maxlength=200 placeholder="输入子工作项标题"><button class=primary>添加</button></form><select aria-label="关联已有工作项"><option value="">关联已有工作项</option>'+data.tasks.filter(t=>t.project===x.project&&!t.parent_id&&!descends(x,t.id)).map(t=>'<option value="'+t.id+'">'+esc(t.title)+'</option>').join('')+'</select><small class=error></small>')
 if(parent){
  area.querySelector('.parentName').onclick=()=>{close();edit(parent.id)}
  if(!ro)area.querySelector('.unlink').onclick=()=>commit({project:x.project,parent_id:null})
 }
 area.querySelectorAll('.qKids>div').forEach((r,i)=>{
  let t=kids[i]
  r.querySelector('.kidName').onclick=()=>{close();edit(t.id)}
  if(!ro){
   r.querySelector('.toggle').onclick=()=>{close();quickSave(t,'status',{s:t.s===3?1:3})}
   r.querySelector('.detach').onclick=()=>{close();quickSave(t,'parent',{parent_id:null,project:t.project})}
  }
 })
 if(ro)return
 area.querySelector('select').onchange=e=>{let t=taskIndex.get(+e.target.value);if(t){close();quickSave(t,'parent',{project:t.project,parent_id:x.id})}}
 area.querySelector('form').onsubmit=async e=>{
  e.preventDefault();let title=e.target.querySelector('input').value.trim();if(!title)return
  let form=e.target,button=form.querySelector('button');button.disabled=true
  let row={title,project:x.project,parent_id:x.id,cycle_id:x.cycle_id||null,assignee_id:null,s:1,t:x.t,extra_tags:x.extra_tags||[],r:x.r,days:null,hours:null,start:'',due:'',note:'',rev:1}
  try{row.id=(await api('create',row)).id;if(!data.tasks.includes(x))return
   ctx.tasks.unshift(row);data.tasks.unshift({...row,p:x.p,a:0,comments:[]});close();repaint([x.id,row.id]);toast('子工作项已添加')
  }catch(e){area.querySelector('.error').textContent=e.message;button.disabled=false}
 }
}

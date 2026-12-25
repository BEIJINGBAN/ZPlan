let mode=0,monthStart=today().slice(0,7)+'-01',syncEpoch=0,syncing=false
function viewTabs(){
 return ['看板','列表','表格','日历','甘特图'].map((v,i)=>btn(['Columns3','List','','CalendarDays',''][i],v,'changeView('+i+')',mode===i?'active':'')).join('')
}
function changeView(i){mode=i;list=i===1;render();board.scrollTo(0,0)}
function repaint(keys){
 indexRelations()
 let ids=new Set(keys.filter(Boolean))
 for(let id of [...ids])for(let t of childIndex.get(id)||[])ids.add(t.id)
 drawTasks(ids)
}
function updateRows(container,rows,ids,make){
 if(!rows.some(t=>ids.has(t.id))&&![...ids].some(id=>container.querySelector('[data-task="'+id+'"]')))return
 let nodes=new Map([...container.querySelectorAll(':scope > [data-task]')].map(el=>[+el.dataset.task,el]))
 for(let id of ids){nodes.get(id)?.remove();nodes.delete(id)}
 let next=container.querySelector('.add')
 for(let i=rows.length-1;i>=0;i--){
  let x=rows[i],el=nodes.get(x.id)
  if(!el){
   if(next)next.insertAdjacentHTML('beforebegin',make(x))
   else container.insertAdjacentHTML('beforeend',make(x))
   el=next?next.previousElementSibling:container.lastElementChild
  }
  next=el
 }
}
function updateColumns(tasks,ids){
 states.forEach((st,i)=>{
  let col=board.children[i],rows=tasks.filter(t=>t.s===i)
  col.querySelector('.line small').textContent=rows.length
  updateRows(col,rows,ids,card)
  if(rows.length)col.querySelector('.blank')?.remove()
  else if(!col.querySelector('.blank'))col.querySelector('.line').insertAdjacentHTML('afterend','<div class=blank>'+icon('Inbox')+'<span>暂无'+st+'任务</span></div>')
 })
}
function paused(){return document.hidden||!role||!space||!ctx?.cursor?.length||document.querySelector('dialog[open]')||drag||data?.tasks.some(t=>t.busy)}
async function syncChanges(){
 if(syncing||paused())return
 syncing=true
 let epoch=syncEpoch,base=ctx,origin=space
 try{
  let since=base.cursor[0].n,x=await api('load',{since})
  if(epoch!==syncEpoch||ctx!==base||origin!==space||paused())return
  if(!x.spaces.some(w=>w.id===space)||!x.delta||x.cursor[0].n<since)return await loadBoard()
  let meta=['me','spaces','members','projects','labels','cycles','pending','inbox','keys'].some(k=>JSON.stringify(x[k])!==JSON.stringify(base[k]))
  if(!meta&&!x.delta.length)return
  let ids=new Set(x.delta.map(t=>t.id)),keys=[...ids]
  x.tasks=x.delta.filter(t=>!t.deleted).concat(base.tasks.filter(t=>!ids.has(t.id))).sort((a,b)=>b.id-a.id)
  x.comments=base.comments.filter(c=>!ids.has(c.task)).concat(x.deltaComments)
  if(meta)return applyBoard(x)
  let comments=new Map()
  for(let c of x.deltaComments){
   if(!comments.has(c.task))comments.set(c.task,[])
   comments.get(c.task).push((people.find(m=>m?.id===c.uid)?.name||'历史成员')+' · '+c.body)
  }
  for(let t of x.delta)keys.push(t.parent_id,taskIndex.get(t.id)?.parent_id)
  data.tasks=x.tasks.map(t=>ids.has(t.id)?{...t,p:x.projects.findIndex(y=>y.id===t.project),a:Math.max(0,people.findIndex(m=>m?.id===t.assignee_id)),comments:comments.get(t.id)||[]}:taskIndex.get(t.id))
  ctx=x;repaint(keys)
 }catch(e){if(e.message==='请重新登录'&&epoch===syncEpoch)location.reload()}
 finally{syncing=false}
}
setInterval(syncChanges,30000)
document.addEventListener('visibilitychange',syncChanges)
function jumpMonth(delta){
 let date=new Date(monthStart+'T12:00:00')
 date.setMonth(date.getMonth()+delta)
 monthStart=delta?isoDay(date):today().slice(0,7)+'-01'
 drawTasks();board.scrollTo(0,0)
}
function tableRow(t){
 let kids=childrenOf(t),values={status:states[t.s],owner:names[t.a],priority:pri[t.r],label:tagIds(t).map(i=>tags[i]).join('、'),dates:[t.start||'—',t.due||'—'].join(' → '),effort:t.days?t.days+' 天':t.hours!=null?t.hours+' 小时':'未估算',cycle:cycleIndex.get(t.cycle_id)?.name||'未设置',project:data.projects[t.p],children:kids.length+' 项',comments:t.comments.length+' 条'}
 return '<tr data-task="'+t.id+'"><td><button class=sheetTitle><small>'+code(t)+'</small>'+esc(t.title)+'</button></td>'+Object.entries(values).map(([k,v])=>'<td><button data-field="'+k+'" '+(role==='view'&&!['comments','children'].includes(k)?'disabled':'')+' aria-label="'+propNames[k]+' · '+esc(v)+'">'+(k==='status'?stateIcon(t.s):k==='priority'?priorityMark(t.r):'')+esc(v)+'</button></td>').join('')+'</tr>'
}
function eventButton(t,extra='',style=''){
 return '<button class="eventTag '+extra+'" data-task="'+t.id+'" style="--ink:'+stateHue[t.s]+';'+style+'" title="'+esc(t.title+' · '+states[t.s]+' '+(t.start||'')+' – '+(t.due||''))+'">'+esc(t.title)+'</button>'
}
function showPlan(tasks,ids){
 board.className='plan mode'+mode
 if(mode===2){
  if(ids&&tasks.length&&board.querySelector('tbody tr'))return updateRows(board.querySelector('tbody'),tasks,ids,tableRow)
  board.innerHTML='<table class=sheet><thead><tr>'+['工作项','状态','负责人','优先级','标签','开始 → 截止','工时','周期','所属项目','子项','评论'].map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+tasks.map(tableRow).join('')+'</tbody></table>'+(tasks.length?'':'<p>暂无符合条件的任务</p>')
  return
 }
 let now=today(),dt=new Date(monthStart+'T12:00:00'),offset=(dt.getDay()+6)%7
 let count=new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate()
 let dates=Array.from({length:mode===3?Math.ceil((offset+count)/7)*7:count},(_,i)=>plus(monthStart,i-(mode===3?offset:0)))
 let scheduled=tasks.filter(t=>t.start||t.due),pending=tasks.filter(t=>!t.start&&!t.due)
 let hits=(t,v)=>(t.start||t.due)<=v&&(t.due||t.start)>=v
 let html='<div class=planNav>'+btn('ChevronRight','','jumpMonth(-1)','backMonth')+'<strong>'+monthStart.slice(0,4)+' 年 '+Number(monthStart.slice(5,7))+' 月</strong>'+btn('ChevronRight','','jumpMonth(1)')+btn('','今天','jumpMonth(0)','outline')+'<small>未排期 '+pending.length+'</small></div>'
 if(mode===3){
  html+='<div class=monthGrid>'+Array.from('一二三四五六日').map(v=>'<b>周'+v+'</b>').join('')+dates.map(v=>'<div class="dayBox '+(v===now?'current':v.slice(0,7)!==monthStart.slice(0,7)?'mutedDay':'')+'"><div><b>'+Number(v.slice(-2))+'</b>'+(role==='view'?'':btn('Plus','','edit(0,1,\''+v+'\')'))+'</div>'+scheduled.filter(t=>hits(t,v)).map(t=>eventButton(t)).join('')+'</div>').join('')+'</div>'
 }else{
  let rows=scheduled.filter(t=>(t.start||t.due)<=dates.at(-1)&&(t.due||t.start)>=monthStart)
  let n=dates.indexOf(now)
  html+='<div class=timeline style="--days:'+count+'"><div class=track><b>工作项</b>'+dates.map((v,i)=>'<small class="'+(v===now?'today':(offset+i)%7>4?'weekend':'')+'">'+v.slice(-2)+'</small>').join('')+'</div>'+rows.map(t=>{
   let a=dates.findIndex(v=>hits(t,v)),b=dates.findLastIndex(v=>hits(t,v))
   return '<div class=track><button class=trackName data-task="'+t.id+'">'+stateIcon(t.s)+esc(t.title)+'</button>'+(n<0?'':'<i style="grid-column:'+(n+2)+'"></i>')+eventButton(t,'bar','grid-column:'+(a+2)+' / span '+(b-a+1))+'</div>'
  }).join('')+'</div>'+(rows.length?'':'<p>本月没有已排期任务，可切换月份查看。</p>')
 }
 board.innerHTML=html+(pending.length?'<div class=unscheduled><strong>未排期</strong>'+pending.map(t=>eventButton(t)).join('')+'</div>':'')
 board.querySelector('.backMonth').ariaLabel='上个月'
 board.querySelector('.backMonth+strong+button').ariaLabel='下个月'
}

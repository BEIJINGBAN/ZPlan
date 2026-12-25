const propNames={more:'更多操作',cycle:'周期',children:'子工作项',project:'所属项目',status:'状态',owner:'负责人',priority:'优先级',label:'标签',effort:'预计工时',dates:'时间安排',title:'修改标题',comments:'评论'}
const stateHue=['#77869e','#506dc0','#bc770e','#008169','#87909f'],levelHue=['#62809b','#26817a','#e08324','#da414e']
const stateIcon=i=>'<i class="qstate s'+i+'" style="--hue:'+stateHue[i]+'">'+icon(['CircleDashed','Circle','ChartPie','CircleCheck','X'][i])+'</i>'
const priorityMark=i=>'<i class=qpriority style="--hue:'+levelHue[i]+'">'+[0,1,2,3].map(n=>'<i style="height:'+(5+3*n)+'px;opacity:'+(n<=i?1:.18)+'"></i>').join('')+'</i>'
const watchIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>'
const projectMark=i=>'<i class=qproject style="--hue:'+['#058b83','#6371d0','#b35f9e','#dd883b'][i%4]+'">'+icon('Box')+'</i>'
const optionText=t=>'<span class=qtext>'+esc(t)+'</span>'
function quickFace(i){return '<span class="qavatar tone'+(i%5)+'">'+(i?esc(Array.from(names[i]||'?')[0]):icon('CircleUserRound'))+'</span>'}
function card(x){
 const ro=role==='view',id=x.id
 function field(key,value,markup){
  let label=propNames[key]+(value?' · '+value:'')
  return '<button type=button class="prop prop-'+key+'" data-field="'+key+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+(ro&&!['more','comments','children'].includes(key)?'disabled':'')+'>'+markup+'</button>'
 }
 const span=[x.start,x.due].filter(Boolean).join(' 至 '),estimate=x.days?x.days+' 天':x.hours!=null?x.hours+' 小时':'未估算'
 const cycle=cycleIndex.get(x.cycle_id)?.name,kids=childrenOf(x),active=kids.filter(y=>y.s!==4),done=active.filter(y=>y.s===3).length,parent=taskIndex.get(x.parent_id)
 const progress=active.length?done+'/'+active.length:'子项已取消',labels=tagIds(x)
 const sub=active.length?'<span class=kMeter><i style="width:'+Math.round(done*100/active.length)+'%"></i></span>':''
 return '<article class="card taskCard" data-task="'+id+'" tabindex=0 draggable="'+(!ro&&!x.busy)+'">'+
 '<div class=qhead><span class=qcode>'+(x.busy?'<i class=saving></i>':'')+code(x)+'</span>'+(p<0?optionText(data.projects[x.p]):'')+field('more','','<svg viewBox="0 0 20 20" fill="currentColor">'+[4,10,16].map(n=>'<circle cx="'+n+'" cy="10" r="1.6"/>').join('')+'</svg>')+'</div>'+
 (parent?'<div class=qAncestor>'+treeIcon+optionText(parent.title)+'</div>':'')+
 '<div class=qtitle><h3>'+esc(x.title)+'</h3>'+(ro?'':field('title','',icon('PencilLine')))+'</div>'+
 '<div class=qbadges>'+field('status',states[x.s],stateIcon(x.s)+(list?optionText(states[x.s]):''))+field('priority',pri[x.r],priorityMark(x.r))+field('label',labels.map(k=>tags[k]).join('、'),labels.map(tagPill).join(''))+'</div>'+
 (cycle||kids.length?'<div class=qCycleRow>'+(cycle?field('cycle',cycle,icon('RefreshCw')+optionText(cycle)):'')+(kids.length?field('children',progress,treeIcon+sub+progress):'')+'</div>':'')+
 field('dates',span||'未排期',period(x)||'<span class=period>'+icon('CalendarDays')+'未排期</span>')+
 '<div class=qfoot>'+field('effort',estimate,watchIcon+estimate)+(x.comments.length?field('comments',String(x.comments.length),icon('MessageSquare')+x.comments.length):'')+field('owner',names[x.a],quickFace(x.a))+'</div></article>'
}
function taskBy(el){return data.tasks.find(x=>x.id===Number(el.closest('[data-task]')?.dataset.task))}
board.addEventListener('click',event=>{
 const x=taskBy(event.target);if(!x)return
 const b=event.target.closest('[data-field]')
 if(b)quickMenu(x,b);else edit(x.id)
})
board.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.taskCard'))edit(taskBy(e.target).id)})
board.addEventListener('dragstart',e=>{
 let x=taskBy(e.target);if(!x||role==='view'||x.busy){e.preventDefault();return}
 drag=x.id;e.dataTransfer.setData('text/plain',String(drag));e.dataTransfer.effectAllowed='move'
})
board.addEventListener('dragend',()=>{drag=null;board.querySelectorAll('.over').forEach(el=>el.classList.remove('over'))})
function move(s){let x=data.tasks.find(t=>t.id===drag);drag=null;if(x&&s!==x.s)quickSave(x,'status',{s})}
function focusChip(id,key){
 let el=board.querySelector('[data-task="'+id+'"] [data-field="'+key+'"]')
 if(el&&!d.open&&!document.querySelector('dialog[open]'))el.focus({preventScroll:true})
}
async function quickSave(x,field,changes){
 if(role==='view'||x.busy||!data.tasks.includes(x))return
 if(Object.keys(changes).every(k=>x[k]===changes[k]))return
 let old={...x},origin=space,linked=field==='project'&&(childrenOf(x).length||x.parent_id||x.cycle_id)
 if(linked&&!confirm('移到另一个项目会解除父子关系和原周期，其他任务保留在原项目。继续？'))return
 if(field==='project')Object.assign(changes,{parent_id:null,cycle_id:null})
 Object.assign(x,changes,{busy:true})
 repaint([x.id,old.parent_id,x.parent_id])
 try{
  let res=await api('patch',{field,...changes,id:x.id,rev:old.rev})
  x.rev=res.rev
  if(origin!==space||!data.tasks.includes(x))return
  Object.assign(ctx.tasks.find(t=>t.id===x.id),changes,{rev:res.rev})
  if(linked)await loadBoard().catch(()=>toast('已保存，请刷新查看关联变化'));if(field==='project')toast('已移至「'+data.projects[x.p]+'」')
  else if(!board.querySelector('[data-task="'+x.id+'"]'))toast('已保存，任务已移出当前视图')
 }catch(e){Object.assign(x,old);toast('未保存，已还原。'+e.message)}
 finally{
  x.busy=false
  if(origin===space&&data.tasks.includes(x)){
   let cardEl=board.querySelector('[data-task="'+x.id+'"]')
   if(x.rev===old.rev)repaint([x.id,old.parent_id,changes.parent_id])
   else if(cardEl){cardEl.querySelector('.saving')?.remove();cardEl.draggable=mode<2&&role!=='view'}
  }
 }
}
function quickMenu(x,anchor,key=anchor.dataset.field){
 if(role==='view'&&!['more','comments','children'].includes(key))return
 if(x.busy)return toast('上一项修改正在保存')
 const pop=document.createElement('dialog'),rect=anchor.getBoundingClientRect()
 pop.className='quickPanel qp-'+key
 pop.setAttribute('aria-label',propNames[key])
 pop.innerHTML='<div class=qpHeader><strong>'+propNames[key]+'</strong><button type=button aria-label="关闭">'+icon('X')+'</button></div><div class=qpBody></div>'
 document.body.append(pop)
 const area=pop.querySelector('.qpBody'),close=()=>{pop.close();pop.remove()}
 pop.querySelector('button').onclick=close
 pop.addEventListener('cancel',e=>{e.preventDefault();close()})
 pop.addEventListener('click',e=>{if(e.target===pop){let r=pop.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
 const commit=changes=>{close();quickSave(x,key,changes);focusChip(x.id,key)}
 function place(){
  if(!pop.isConnected||innerWidth<=620)return
  let w=pop.offsetWidth,h=pop.offsetHeight
  pop.style.left=Math.max(10,Math.min(rect.left,innerWidth-w-12))+'px'
  pop.style.top=Math.max(10,Math.min(rect.bottom+h+12<innerHeight?rect.bottom+6:rect.top-h-6,innerHeight-h-12))+'px'
 }
 let observer=new ResizeObserver(place)
 pop.onclose=()=>observer.disconnect()
 const actions='<div class=qpActions><button type=button class=outline>取消</button><button class=primary>保存</button></div>'
 if(key==='more'){
  const menu=role==='view'?['children','comments']:['cycle','children','comments','title']
  area.innerHTML='<div class=qChoices>'+menu.map(k=>'<button data-action="'+k+'">'+({cycle:icon('RefreshCw'),children:treeIcon,comments:icon('MessageSquare'),title:icon('PencilLine')})[k]+propNames[k]+'</button>').join('')+'</div>'
  area.onclick=e=>{let b=e.target.closest('[data-action]');if(b){close();quickMenu(x,anchor,b.dataset.action)}}
 }else if(key==='label'){
  area.innerHTML='<div class=tagOptions>'+tagChecks(tagIds(x))+'</div><div class=qManage><button>新建标签</button><button>管理标签</button></div>'+actions
  area.querySelector('.outline').onclick=close
  area.querySelector('.primary').onclick=()=>{
   let ids=selectedTags(area)
   if(ids.length)commit(tagValues(ids,x.t))
   else area.querySelector('.primary').textContent='至少选一个标签'
  }
  area.querySelector('.tagOptions').onchange=()=>area.querySelector('.primary').textContent='保存'
  area.querySelectorAll('.qManage button').forEach((b,i)=>b.onclick=()=>labelDialog(i?undefined:-1))
 }else if(key==='cycle'||key==='children'){linkMenu(x,key,area,close,commit)}else if(key==='dates'){
  chosen={start:x.start||'',due:x.due||''};focusDate='start'
  viewMonth=new Date((chosen.start||chosen.due||today()).slice(0,7)+'-01T12:00:00')
  area.innerHTML='<div id=dates data-state="'+x.s+'"></div><div class=quick>'+btn('','今天','preset(0)')+btn('','3 天','preset(2)')+btn('','一周','preset(6)')+btn('','清空','preset(null)')+'</div>'+actions
  paintDates()
  area.querySelector('.outline').onclick=close
  area.querySelector('.primary').onclick=()=>commit({...chosen})
 }else if(key==='title'||key==='comments'){
  let discussing=key==='comments'
  area.innerHTML=(discussing?'<div class=qNotes>'+(x.comments.map(c=>'<p>'+esc(c)+'</p>').join('')||'<small>暂无评论</small>')+'</div>':'')+(role==='view'?'':'<form><textarea autofocus required rows=3 maxlength="'+(discussing?5000:200)+'" placeholder="'+(discussing?'添加评论':'任务标题')+'">'+(discussing?'':esc(x.title))+'</textarea>'+actions+'<small role=alert></small></form>')
  let form=area.querySelector('form')
  if(form){
   form.querySelector('.outline').onclick=close
   form.onsubmit=async e=>{
    e.preventDefault()
    let value=form.querySelector('textarea').value.trim()
    if(!value)return
    if(!discussing)return commit({title:value})
    const button=form.querySelector('.primary');button.disabled=true
    try{
     await api('comment',{id:x.id,body:value})
     if(data.tasks.includes(x)){
      ctx.comments.push({task:x.id,uid:me.id,body:value,stamp:new Date().toISOString().slice(0,19).replace('T',' ')})
      x.comments.push(me.name+' · '+value);repaint([x.id])
     }
     close()
    }catch(e){form.querySelector('small').textContent=e.message;button.disabled=false}
   }
  }
 }else{
  const [options,currentVal,draw,change]={
   project:[data.projects,x.p,projectMark,i=>({p:i,project:ctx.projects[i].id})],
   status:[states,x.s,stateIcon,i=>({s:i})],
   priority:[pri,x.r,priorityMark,i=>({r:i})],
   owner:[names,x.a,quickFace,i=>({a:i,assignee_id:people[i]?.id||null})],
   effort:[['未估算',...Array.from({length:30},(_,i)=>(i+1)+' 天')],x.hours!=null?-1:x.days||0,()=>watchIcon,i=>({days:i||null,hours:null})]
  }[key]
  const search=options.length>7
  area.innerHTML=(search?'<input autofocus type=search placeholder="搜索'+propNames[key]+'">':'')+'<div class=qChoices></div>'
  const choices=area.querySelector('.qChoices')
  function show(query=''){
   choices.innerHTML=options.map((v,i)=>v.toLowerCase().includes(query)?'<button type=button data-val="'+i+'" aria-pressed="'+(i===currentVal)+'">'+draw(i)+optionText(v)+(i===currentVal?icon('Check'):'')+'</button>':'').join('')||'<small>无匹配项</small>'
  }
  show()
  if(search)area.querySelector('input').oninput=e=>show(e.target.value.trim().toLowerCase())
  choices.onclick=e=>{let b=e.target.closest('[data-val]');if(b)commit(change(+b.dataset.val))}
 }
 pop.showModal();place();observer.observe(pop)
 if(key==='title')area.querySelector('textarea').select()
}

loadBoard().catch(()=>auth())

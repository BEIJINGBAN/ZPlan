const isoDay=dt=>[dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('-')
const today=()=>isoDay(new Date()),plus=(v,n)=>{let t=new Date(v+'T12:00:00');t.setDate(t.getDate()+n);return isoDay(t)}
function stamp(v){return v.slice(0,4)===today().slice(0,4)?v.slice(5).replace('-','/'):v.replaceAll('-','/')}
function period({start,due,s}){
if(!start&&!due)return ''
let n=due?(Date.parse(due)-Date.parse(today()))/86400000:0
let [status,kind]=s===4?['已取消','cancelled']:s===3?['已完成','done']:due&&n<0?['逾期 '+(-n)+' 天','late']:due&&n===0?['今天截止','soon']:due&&n===1?['明天截止','soon']:due&&n<=3?['剩 '+n+' 天','soon']:start>today()?['尚未开始','future']:due?['剩 '+n+' 天',n<=3?'soon':'normal']:['已排期','normal']
let text=start&&due?stamp(start)+' – '+stamp(due):start?stamp(start)+' 开始':stamp(due)+' 截止'
return '<div class="period '+kind+'">'+icon('CalendarDays')+esc(text)+'<strong>'+status+'</strong></div>'}
let chosen,focusDate,viewMonth
function pickDate(k){focusDate=k;let value=chosen[k]||chosen.start||chosen.due||today();viewMonth=new Date(value.slice(0,7)+'-01T12:00:00');paintDates();($('.quickPanel #month')||$('#month')).scrollIntoView({block:'nearest'})}
function monthBy(n){viewMonth.setMonth(viewMonth.getMonth()+n);paintDates()}
function selectDate(day){
if(focusDate==='start'){chosen.start=day;if(day&&chosen.due&&day>chosen.due)chosen.due='';focusDate='due'}
else{if(day&&chosen.start&&day<chosen.start){chosen.due=chosen.start;chosen.start=day}else chosen.due=day;focusDate=null}
paintDates()}
function preset(n){if(n===null){chosen={start:'',due:''}}else chosen={start:today(),due:plus(today(),n)};focusDate=null;paintDates()}
function paintDates(){
let readonly=role==='view',panel=$('.quickPanel #dates')||$('#dates')
panel.innerHTML='<div class=pair>'+['start','due'].map((k,i)=>'<button type=button '+(readonly?'disabled':'')+' class="dayfield '+(focusDate===k?'selected':'')+'" onclick="pickDate(\''+k+'\')"><small>'+icon('CalendarDays')+(i?'截止日期':'开始日期')+'</small><b>'+esc(chosen[k]||'选择日期')+'</b></button>').join('')+'</div><div id=month></div>'+period({...chosen,s:Number(panel.dataset.state??$('#editor select[name=s]')?.value)})
if(!focusDate)return
let base=isoDay(viewMonth),first=plus(base,-((viewMonth.getDay()+6)%7)),dates=''
for(let i=0;i<42;i++){let day=plus(first,i),classes=[day===today()?'now':'',day.slice(0,7)!==base.slice(0,7)?'dim':'',chosen.start&&day>chosen.start&&day<chosen.due?'between':'',day===chosen.start||day===chosen.due?'picked':''].join(' ')
dates+='<button type=button aria-label="'+day+'" class="'+classes+'" onclick="selectDate(\''+day+'\')">'+Number(day.slice(8))+'</button>'}
panel.querySelector('#month').innerHTML='<div class=cal><div class=row>'+btn('ChevronRight','','monthBy(-1)','prev')+'<b>'+base.slice(0,4)+' 年 '+Number(base.slice(5,7))+' 月</b>'+btn('ChevronRight','','monthBy(1)','push')+'</div><div class=week>'+Array.from('一二三四五六日').map(n=>'<small>'+n+'</small>').join('')+dates+'</div><div class=row>'+btn('','今天','selectDate(today())')+btn('','清除此项',"selectDate('')",'push')+btn('','完成','focusDate=null;paintDates()')+'</div></div>'
panel.querySelector('.prev').ariaLabel='上个月';panel.querySelector('.cal .push').ariaLabel='下个月'}
function formatNote(kind){
let el=$('#note'),a=el.selectionStart,b=el.selectionEnd,sel=el.value.slice(a,b),prefix=['**','- ','- [ ] ','`'][kind],suffix=kind===0||kind===3?prefix:''
el.setRangeText(prefix+sel+suffix,a,b,'end');el.focus();el.setSelectionRange(a+prefix.length,b+prefix.length)}
function previewNote(){let e=$('#note'),v=$('#preview');v.hidden=!v.hidden;e.hidden=!v.hidden
$('#toggleNote').textContent=v.hidden?'预览':'编辑'
v.innerHTML=esc(e.value||'暂无描述').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/^- \[ \] /gm,'☐ ').replace(/^- \[x\] /gmi,'☑ ').replace(/^- /gm,'• ')}
function edit(id=0,s=1,date=""){
let x=data.tasks.find(t=>t.id===id)||{title:'',note:'',p:Math.max(p,0,ctx.projects.findIndex(y=>y.id===cycleIndex.get(+filter.cycle_id)?.project)),s,t:0,r:1,a:0,due:date,start:date,comments:[]}
if(x.busy)return toast('状态正在保存')
let ro=role==='view',origin=space
chosen={start:x.start||'',due:x.due||''};focusDate=null
let comments=ctx.comments.filter(y=>y.task===id)
d.innerHTML='<form id=editor><div class="row top">'+icon('Layers')+'<span>'+esc(data.projects[x.p])+'</span><small>/</small><strong>'+(id?code(x):'新建任务')+'</strong><span class=push></span>'+btn('X','','d.close()')+'</div><div class=split><div class=writing><textarea autofocus name=title rows=2 maxlength=200 placeholder="任务标题" required>'+esc(x.title)+'</textarea><div class=row><b>任务描述</b><button id=toggleNote class=push type=button onclick="previewNote()">预览</button></div><div class=paper><div class=row>'+['<b>B</b>','列表','待办','代码'].map((v,i)=>btn('',v,'formatNote('+i+')')).join('')+'</div><textarea rows=7 id=note maxlength=30000 name=note placeholder="写下目标、实现细节和验收标准…">'+esc(x.note)+'</textarea><div id=preview hidden></div></div>'+(id?'<div class=discussion><b>评论 · '+comments.length+'</b>'+comments.map(c=>'<div class=reply><small>'+esc(ctx.members.find(m=>m.id===c.uid)?.name||'历史成员')+' · '+esc(c.stamp)+' UTC</small><div>'+esc(c.body)+'</div></div>').join('')+(ro?'':'<textarea name=comment maxlength=5000 placeholder="添加评论，保存时提交…"></textarea>')+'</div>':'')+'</div><div class=props><b>任务属性</b>'+sel('所属项目','p',data.projects,x.p)+'<div class=relations></div>'+sel('状态','s',states,x.s)+sel('负责人','a',names,x.a)+sel('优先级','r',pri,x.r)+labelFields(x,ro)+estimateField(x)+'<div class=plan><b>时间安排</b><div id=dates></div>'+(ro?'':'<div class=quick>'+btn('','今天','preset(0)')+btn('','3 天','preset(2)')+btn('','一周','preset(6)')+btn('','清空','preset(null)')+'</div>')+'</div></div></div><div class="row bottom">'+(id&&!ro?btn('Trash2','删除','removeTask('+id+')','danger'):'')+'<small class=error></small><span class=push></span>'+btn('',ro?'关闭':'取消','d.close()','outline')+(ro?'':'<button class=primary>'+(id?'保存修改':'创建任务')+'</button>')+'</div></form>'
let form=$('#editor')
let rel=()=>{let project=ctx.projects[+form.elements.p.value].id;form.querySelector('.relations').innerHTML=relationshipOptions(project,id,x.cycle_id??(!id?filter.cycle_id:null),x.parent_id)}
form.elements.p.onchange=rel;rel()
form.elements.s.onchange=paintDates;paintDates()
if(ro){form.querySelectorAll('input,select,textarea,.paper button').forEach(e=>e.disabled=true);previewNote()}
form.onsubmit=async e=>{
e.preventDefault();if(ro||space!==origin)return
let o=Object.fromEntries(new FormData(form)),project=ctx.projects[+o.p],assignee=people[+o.a],b=form.querySelector('.primary'),label=b.textContent
let oldParent=x.parent_id,unlinks=id&&project.id!==x.project&&childrenOf(x).length
if(unlinks&&!confirm('跨项目后子工作项将保留在原项目并解除关联，继续？'))return
let ids=selectedTags(form);if(!ids.length)return errorMsg(Error('请至少选择一个标签'))
let body={id,cycle_id:+o.cycle_id||null,parent_id:+o.parent_id||null,rev:x.rev,title:o.title.trim(),note:o.note,project:project.id,assignee_id:assignee?.id||null,s:+o.s,r:+o.r,...tagValues(ids,x.t),...chosen,days:+o.days||null,hours:o.days==='old'?x.hours:null}
if(!body.title)return errorMsg(Error('请填写任务标题'))
if(id&&o.comment.trim())body.comment=o.comment.trim()
if(form.dataset.busy)return
b.textContent='保存中…'
await guarded(form,async()=>{
let result=await api(id?'update':'create',body)
if(origin!==space)return
let row={...body,id:result.id,rev:(x.rev||0)+1}
if(body.comment){ctx.comments.push({task:id,uid:me.id,body:body.comment,stamp:new Date().toISOString().slice(0,19).replace('T',' ')});x.comments.push(me.name+' · '+body.comment)}
if(id){Object.assign(ctx.tasks.find(y=>y.id===id),row)}else{ctx.tasks.unshift(row);data.tasks.unshift(x)}
Object.assign(x,row,{p:+o.p,a:+o.a})
if(d.contains(form))d.close();if(unlinks)await loadBoard()
if(p>=0&&p!==+o.p)go(+o.p);else repaint([x.id,x.parent_id,oldParent])
toast('任务已保存')})
b.textContent=label}
d.showModal();d.scrollTop=0}
const hosted=location.hostname.endsWith('.chatgpt.site')
function connections(){
let base=location.origin
popup('API 与 MCP','<small>仅授权当前工作区，90 天后过期。权限不会超过你的成员角色。修改密码将撤销全部授权。</small>'+btn('Plus','创建访问密钥','issueKey()','primary')+(hosted?btn('Layers','配对 ChatGPT 插件','issueKey(true)','outline'):'')+'<b>已授权</b>'+(ctx.keys.length?ctx.keys.map(k=>'<div class=row>'+esc(k.label)+' · '+(k.scope==='read'?'只读':'读写')+'<small>'+new Date(k.expires*1000).toLocaleDateString()+' 到期</small>'+btn('','撤销','revokeKey('+k.id+')','push danger')+'</div>').join(''):'<small>暂无授权</small>')+'<b>开放 API · POST</b><code>'+base+'/api/v1</code><b>外部 MCP · Streamable HTTP</b><code>'+base+'/mcp/external</code><small>两种方式都要配置 Authorization 请求头。请勿将访问密钥发到聊天中。</small><code>Authorization: Bearer &lt;访问密钥&gt;\nContent-Type: application/json\n\n{"op":"list_tasks"}</code>'+btn('Files','查看接口参数','showApi()','outline'))}
function showApi(){popup('接口参数','<small>POST /api/v1 使用 JSON，操作名填入 op。MCP 使用同名工具，参数中省略 op。id 为任务编号，rev 取自最新任务。日期格式 YYYY-MM-DD。</small>'+['list_projects','list_members','list_labels · 标签 ID、名称及颜色','list_tasks · 可选 project、before，每页最多 100 项','create_task · project、title，可选 note、assignee_id、s、r、t、extra_tags（附加标签 ID 数组）、start、due、days','change_status · id、rev、s（0 待规划，1 待处理，2 进行中，3 已完成，4 已取消）','schedule_task · id、rev、start、due，空字符串清空','estimate_task · id、rev、days（1–30 天）','add_comment · id、body'].map(s=>'<code>'+s+'</code>').join('')+btn('','返回','connections()','outline'))}
function issueKey(pair=false){modal(pair?'连接 ChatGPT':'创建访问密钥',(pair?'<small>在自己的 ChatGPT 中调用 connect_gplan。仅输入你本人发起的配对码，不要使用其他人发来的码。</small><label>配对码<input name=code required pattern="[a-f0-9]{14}"></label>':'')+'<label>名称<input name=label maxlength=48 required value="'+(pair?'ChatGPT':'')+'" placeholder="例如个人自动化"></label><label>权限<select name=scope><option value=read>只读</option>'+(role!=='view'?'<option value=write>读写任务和评论</option>':'')+'</select></label>',async o=>{
let res=await api(pair?'pair':'issue',o)
ctx.keys.push({id:res.id,label:o.label,scope:o.scope,expires:Math.floor(Date.now()/1000)+7776000})
if(pair){await loadBoard();connections();toast('配对成功')}else popup('请保存访问密钥','<small>仅显示这一次，请存入密码管理器。</small><textarea readonly id=issued rows=3>'+res.token+'</textarea>'+btn('','复制密钥','copyToken()','primary')+btn('','完成','connections()','outline'))
return false},pair?'授权连接':'创建')}
async function copyToken(){let t=$('#issued');t.select();await navigator.clipboard.writeText(t.value);t.nextElementSibling.textContent='已复制'}
async function revokeKey(id){if(confirm('立即撤销此授权？')){await api('revoke',{id});ctx.keys=ctx.keys.filter(k=>k.id!==id);connections()}}
function syncTags(rows){
tags.length=colors.length=0
for(let r of rows){tags[r.id]=r.name;colors[r.id]=r.color}}
function estimateField(x){
return '<label>预计工时<select name="days"><option value="">未估算</option>'+(x.hours!=null?'<option value="old" selected>保留原值 · '+Number(x.hours)+' 小时</option>':'')+Array.from({length:30},(_,i)=>'<option value="'+(i+1)+'" '+(x.days===i+1?'selected':'')+'>'+(i+1)+' 天</option>').join('')+'</select></label>'}
function tagIds(x){return [x.t,...(x.extra_tags||[])]}
function tagPill(i){return '<span class=qtint style="--hue:'+colors[i]+'"><i></i>'+optionText(tags[i])+'</span>'}
function tagChecks(ids,ro=false){
 return tags.map((name,i)=>'<label class=tagOption><input type=checkbox name=labelId value="'+i+'" '+(ids.includes(i)?'checked ':'')+(ro?'disabled':'')+'>'+tagPill(i)+'</label>').join('')
}
function selectedTags(root){return [...root.querySelectorAll('input[name=labelId]:checked')].map(el=>Number(el.value))}
function tagValues(ids,primary){let t=ids.includes(primary)?primary:ids[0];return {t,extra_tags:ids.filter(k=>k!==t)}}
function labelFields(x,ro){
 return '<div><small>标签 · 可多选</small><div class=tagOptions>'+tagChecks(tagIds(x),ro)+'</div></div>'+(ro?'':'<div class=labelActions>'+btn('Plus','新建标签','labelDialog(-1)')+btn('PencilLine','管理标签','labelDialog()')+'</div>')
}
function labelDialog(id){
if(role==='view')return
let until=space,where=document.querySelector('dialog[open] .tagOptions'),box=document.createElement('dialog')
document.body.append(box);box.onclose=()=>box.remove()
function paint(i){
let list=i===undefined,isNew=i===-1
box.innerHTML='<div class=row><strong>'+(list?'标签管理':isNew?'新建标签':'修改标签')+'</strong><button type=button class=push aria-label="关闭">'+icon('X')+'</button></div><div class=panel></div>'
box.querySelector('button').onclick=()=>box.close()
let panel=box.querySelector('.panel')
if(list){
panel.innerHTML='<button class=primary>新建标签</button>'+tags.map((t,k)=>'<div class=row><span class=tag style="--fg:'+colors[k]+';--bg:'+colors[k]+'18">'+esc(t)+'</span><button class="outline push">修改</button></div>').join('')
panel.querySelectorAll('button').forEach((b,k)=>b.onclick=()=>paint(k-1));return}
panel.innerHTML='<form><label>标签名称<input name=name maxlength=24 required placeholder="例如：需求评审" value="'+esc(isNew?'':tags[i])+'"></label><label>标签颜色<input name=color type=color value="'+(isNew?'#346be7':colors[i])+'"></label><div class=swatches>'+['#346be7','#7c46cc','#b92b79','#ce3644','#c2660b','#28804a','#097e85','#55647e'].map(c=>'<button type=button aria-label="'+c+'" style="background:'+c+'"></button>').join('')+'</div><small>'+(isNew?'当前工作区成员均可使用。':'保存后，使用该标签的所有任务都会显示新名称和颜色。')+'</small><div class=error role=alert></div><div class=row><button type=button class="outline push">取消</button><button class=primary>保存标签</button></div></form>'
let form=panel.querySelector('form')
form.querySelector('.outline').onclick=()=>where?box.close():paint()
form.querySelectorAll('.swatches button').forEach(b=>b.onclick=()=>form.elements.color.value=b.ariaLabel)
form.onsubmit=async e=>{
e.preventDefault();let submit=form.querySelector('.primary');submit.disabled=true
try{
let name=form.elements.name.value.trim()
if(!name||tags.some((t,k)=>k!==i&&t.toLowerCase()===name.toLowerCase()))throw Error('请填写不重复的标签名称')
let row=await api('label',{id:isNew?null:i,name,color:form.elements.color.value})
if(space!==until)return box.close()
ctx.labels[row.id]=row;tags[row.id]=row.name;colors[row.id]=row.color
if(where){let ids=selectedTags(where);if(isNew)ids.push(row.id);where.innerHTML=tagChecks(ids);box.close()}else paint()
render();toast('标签已保存')
}catch(err){form.querySelector('.error').textContent=err.message}finally{submit.disabled=false}}
form.elements.name.focus()}
paint(id);box.showModal()}

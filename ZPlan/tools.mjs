import fs from 'node:fs'
let properties=Object.fromEntries(['id','rev','project','before','s','t','r','assignee_id','start','due','title','note','body'].map((k,i)=>[k,{type:i<8?'integer':'string'}]))
properties.s.description='0 待规划，1 待处理，2 进行中，3 已完成，4 已取消'
properties.r.description='优先级 0 低，1 中，2 高，3 紧急'
properties.t.description='工作区标签 ID，取自 list_labels'
for(let k of ['start','due'])properties[k].description='YYYY-MM-DD，空字符串清空'
properties.days={type:'integer',minimum:1,maximum:30,description:'预计工时（天）'}
properties.parent_id={type:'integer',description:'同项目父工作项 ID'}
properties.cycle_id={type:'integer',description:'同项目周期 ID'}
properties.extra_tags={type:'array',items:{type:'integer'},description:'附加标签 ID，不重复且不包含主标签 t'}
let tools=[]
function add(name,description,req='',opt=''){
let arr=s=>s.split(' ').filter(Boolean)
tools.push({name,description,inputSchema:{type:'object',properties:Object.fromEntries(arr(req+' '+opt).map(k=>[k,properties[k]])),required:arr(req),additionalProperties:false},annotations:{readOnlyHint:name.startsWith('list_'),destructiveHint:false}})}
add('list_cycles','查询项目周期')
add('list_labels','列出工作区标签及颜色')
add('list_projects','列出当前工作区的项目')
add('list_members','列出可指派的成员')
add('list_tasks','按 ID 倒序返回最多 100 个任务，before 传上一页最小 ID','','project before')
add('create_task','创建任务，assignee_id 只能使用成员 ID','project title','start due note s r t extra_tags assignee_id days parent_id cycle_id')
add('change_status','修改状态，rev 取自 list_tasks','id rev s')
add('schedule_task','设置开始和截止日期，rev 取自 list_tasks','id rev start due')
add('estimate_task','设置预计工时，rev 取自 list_tasks','id rev days')
add('add_comment','添加评论','id body')
fs.writeFileSync('tools.json',JSON.stringify(tools,null,2))

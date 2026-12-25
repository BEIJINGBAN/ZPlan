import fs from 'node:fs'
let fields=['project','title','note','s','t','r','assignee_id','start','due','hours','days','cycle_id','parent_id','deleted']
let q={},uid="(SELECT uid FROM sessions WHERE token=$sid AND expires>unixepoch())",space="$space",member="SELECT role FROM workspace_members WHERE space=$space AND uid="+uid,owner="("+member+")='owner'",write="("+member+") IN ('owner','edit')",projects="SELECT id FROM projects WHERE space=$space"
q.limit="INSERT INTO attempts VALUES($bucket,1,unixepoch()+300) ON CONFLICT(bucket) DO UPDATE SET n=CASE WHEN until_at<=unixepoch() THEN 1 ELSE n+1 END,until_at=CASE WHEN until_at<=unixepoch() THEN unixepoch()+300 ELSE until_at END WHERE n<30 OR until_at<=unixepoch() RETURNING n"
q.createUser="INSERT INTO users(login,name,salt,digest,first_space,initial_role,must_change) SELECT $login,trim($name),$salt,$digest,$space,$role,1 WHERE "+owner+" AND $role IN ('edit','view') ON CONFLICT(login) DO NOTHING RETURNING id"
q.activate="UPDATE users SET salt=$salt,digest=$digest,must_change=0 WHERE id=$uid AND must_change=1 AND digest=$previous RETURNING id"
q.lookup="SELECT id,salt,digest,must_change,first_space FROM users WHERE login=$login"
q.register="INSERT INTO users(login,name,salt,digest,legacy) SELECT $login,$name,$salt,$digest,(SELECT id FROM accounts WHERE keyhash=$legacy) WHERE $legacy='' OR EXISTS(SELECT 1 FROM accounts WHERE keyhash=$legacy) ON CONFLICT DO NOTHING RETURNING id"
q.session="INSERT INTO sessions SELECT $newtoken,id,unixepoch()+$ttl FROM users WHERE id=$uid AND digest=$digest AND must_change=0 RETURNING uid"
q.logout="DELETE FROM sessions WHERE token=$sid RETURNING uid"
q.password="UPDATE users SET salt=$salt,digest=$digest WHERE id="+uid+" AND digest=$previous RETURNING id"
q.credentials="SELECT id,salt,digest FROM users WHERE id="+uid
q.profile="UPDATE users SET name=trim($name) WHERE id="+uid+" AND length(trim($name)) BETWEEN 1 AND 32 RETURNING id"
q.me="SELECT id,login,name FROM users WHERE id="+uid
q.spaces="SELECT w.id,title,role FROM workspaces w JOIN workspace_members m ON m.space=w.id WHERE m.uid="+uid+" ORDER BY CASE WHEN w.id=(SELECT first_space FROM users WHERE id="+uid+") THEN 0 ELSE 1 END,w.rowid"
q.inbox="SELECT i.id,w.title,i.role FROM invitations i JOIN workspaces w ON w.id=i.space WHERE i.uid="+uid
q.accept="INSERT INTO workspace_members SELECT space,uid,role FROM invitations WHERE uid="+uid+" AND id=$id RETURNING space"
q.decline="DELETE FROM invitations WHERE uid="+uid+" AND id=$id RETURNING id"
q.members="SELECT u.id,u.name,u.login,m.role FROM workspace_members m JOIN users u ON u.id=m.uid WHERE m.space=$space AND EXISTS("+member+") ORDER BY u.id"
q.pending="SELECT i.id,u.login,i.role FROM invitations i JOIN users u ON u.id=i.uid WHERE space=$space AND "+owner
q.invite="INSERT INTO invitations(space,uid,role) SELECT $space,id,$role FROM users WHERE login=$login AND $role IN ('view','edit') AND id NOT IN(SELECT uid FROM workspace_members WHERE space=$space) AND "+owner+" ON CONFLICT DO NOTHING RETURNING id"
q.cancel="DELETE FROM invitations WHERE id=$id AND space=$space AND "+owner+" RETURNING id"
q.remove="DELETE FROM workspace_members WHERE uid=$id AND role!='owner' AND space=$space AND "+owner+" RETURNING uid"
q.changeRole="UPDATE workspace_members SET role=$role WHERE uid=$id AND role!='owner' AND $role IN ('view','edit') AND space=$space AND "+owner+" RETURNING uid"
q.legacyMembers="SELECT id,name,role FROM accounts WHERE space=$space AND role!='owner' AND "+owner
q.revokeLegacy="DELETE FROM accounts WHERE space=$space AND id=$id AND role!='owner' AND "+owner+" RETURNING id"
q.projects="SELECT id,name FROM projects WHERE space=$space AND EXISTS("+member+") ORDER BY id"
q.project="INSERT INTO projects(space,name) SELECT $space,trim($name) WHERE length(trim($name)) BETWEEN 1 AND 60 AND "+write+" RETURNING id"
q.tasks="SELECT id,project,title,note,CASE WHEN cancelled=1 THEN 4 ELSE s END AS s,t,extra_tags,r,assignee_id,start,due,hours,days,cycle_id,parent_id,rev FROM tasks WHERE deleted=0 AND project IN("+projects+") AND EXISTS("+member+") ORDER BY id DESC"
q.comments="SELECT c.task,c.body,c.uid,c.stamp FROM task_comments c JOIN tasks t ON t.id=c.task WHERE t.deleted=0 AND t.project IN("+projects+") AND EXISTS("+member+") ORDER BY c.id"
let labelRows="SELECT id,name,color FROM workspace_labels WHERE space=$space UNION ALL SELECT id,name,CASE id WHEN 0 THEN '#b57214' WHEN 1 THEN '#9150cf' WHEN 2 THEN '#2866d6' WHEN 3 THEN '#078878' WHEN 4 THEN '#dc495b' ELSE '#677287' END FROM task_labels WHERE id<6 AND id NOT IN(SELECT id FROM workspace_labels WHERE space=$space)"
q.labels="SELECT * FROM ("+labelRows+") WHERE EXISTS("+member+") ORDER BY id"
let labelCheck=" AND length(trim($name)) BETWEEN 1 AND 24 AND length($color)=7 AND substr($color,1,1)='#' AND substr($color,2) NOT GLOB '*[^a-fA-F0-9]*' AND NOT EXISTS(SELECT 1 FROM ("+labelRows+") WHERE name=trim($name) COLLATE NOCASE AND id!=coalesce($id,-1))"
q.label="INSERT INTO workspace_labels(space,id,name,color) SELECT $space,coalesce($id,(SELECT coalesce(max(id),5)+1 FROM workspace_labels WHERE space=$space AND id>=6)),trim($name),$color WHERE "+write+" AND ($id IS NULL OR $id IN(SELECT id FROM ("+labelRows+")))"+labelCheck+" ON CONFLICT(space,id) DO UPDATE SET name=excluded.name,color=excluded.color RETURNING id,name,color"
let where="id=$id AND rev=$rev AND project IN("+projects+") AND "+write,ok="length(trim($title)) BETWEEN 1 AND 200 AND length($note)<=30000 AND $project IN("+projects+") AND ($assignee_id IS NULL OR $assignee_id IN(SELECT uid FROM workspace_members WHERE space=$space)) AND $s IN (0,1,2,3,4) AND $r IN (0,1,2,3) AND $t IN(SELECT id FROM ("+labelRows+")) AND ($due='' OR date($due)=$due)"
const dates="(coalesce($start,'')='' OR (length($start)=10 AND date($start,'+0 days')=$start)) AND ($due='' OR (length($due)=10 AND date($due,'+0 days')=$due)) AND (coalesce($start,'')='' OR $due='' OR $start<=$due)"
ok+=" AND ($hours IS NULL OR (typeof($hours) IN ('real','integer') AND $hours BETWEEN 0 AND 99999)) AND "+dates
ok+=" AND ($days IS NULL OR (typeof($days)='integer' AND $days BETWEEN 1 AND 30 AND $hours IS NULL))"
let validCycle="($cycle_id IS NULL OR $cycle_id IN(SELECT id FROM cycles WHERE project=$project))"
const acyclic="($parent_id IS NULL OR NOT EXISTS(WITH RECURSIVE lineage(n) AS (SELECT $parent_id UNION SELECT t.parent_id FROM tasks t JOIN lineage l ON l.n=t.id WHERE t.parent_id IS NOT NULL) SELECT 1 FROM lineage WHERE n=$id))"
let validParent="($parent_id IS NULL OR $parent_id IN(SELECT id FROM tasks WHERE deleted=0 AND project=$project))"
ok+=" AND "+validCycle+" AND "+validParent
q.cycles="SELECT id,project,name,start,due,rev FROM cycles WHERE project IN("+projects+") AND EXISTS("+member+") ORDER BY start DESC,id DESC"
let cycleOk=write+" AND $project IN("+projects+") AND length(trim($name)) BETWEEN 1 AND 60 AND $start!='' AND $due!='' AND "+dates
q.cycleCreate="INSERT INTO cycles(project,name,start,due) SELECT $project,trim($name),$start,$due WHERE "+cycleOk+" ON CONFLICT DO NOTHING RETURNING *"
q.cycleEdit="UPDATE cycles SET name=trim($name),start=$start,due=$due,rev=rev+1 WHERE id=$id AND project=$project AND rev=$rev AND "+cycleOk+" AND NOT EXISTS(SELECT 1 FROM cycles WHERE id!=$id AND project=$project AND name=trim($name)) RETURNING *"
// Fixed per-field validation: the client never supplies a SQL identifier.
const extras="coalesce($extra_tags,'[]')"
const validExtras="(json_type(?1,'$.extra_tags') IS NULL OR (json_type(?1,'$.extra_tags')='array' AND NOT EXISTS(SELECT 1 FROM json_each(?1,'$.extra_tags') j WHERE j.type!='integer' OR j.value=$t OR j.value NOT IN (SELECT id FROM ("+labelRows+"))) AND (SELECT count(DISTINCT value) FROM json_each(?1,'$.extra_tags'))=json_array_length(?1,'$.extra_tags')))"
ok+=" AND "+validExtras
const patches={
  cycle:[validCycle+" AND $project=project",'cycle_id'],
  parent:[validParent+" AND $project=project AND "+acyclic,'parent_id'],
  project:['$project IN ('+projects+')','project'],
  status:['$s IN (0,1,2,3,4)','s'],
  owner:['($assignee_id IS NULL OR $assignee_id IN (SELECT uid FROM workspace_members WHERE space=$space))','assignee_id'],
  priority:['$r IN (0,1,2,3)','r'],
  label:['$t IN (SELECT id FROM ('+labelRows+')) AND '+validExtras,'t','extra_tags'],
  effort:["($days IS NULL OR (typeof($days)='integer' AND $days BETWEEN 1 AND 30))",'days','hours'],
  dates:[dates,'start','due'],
  title:["typeof($title)='text' AND length(trim($title)) BETWEEN 1 AND 200",'title']
}
const assignments=[],checks=[]
for(const [key,[check,...cols]] of Object.entries(patches)){
  checks.push("($field='"+key+"' AND "+check+")")
  for(const col of cols)assignments.push(col+"=CASE "+(['parent_id','cycle_id'].includes(col)?"WHEN $field='project' AND project!=$project THEN NULL ":"")+"WHEN $field='"+key+"' THEN "+(col==='extra_tags'?extras:col==='hours'?'NULL':'$'+col)+" ELSE "+col+" END")
}
q.patch="UPDATE tasks SET "+assignments.join(',')+",actor="+uid+",rev=rev+1 WHERE deleted=0 AND "+where+" AND ("+checks.join(' OR ')+") RETURNING id,rev"

q.patch=q.patch.replace("THEN $s ELSE s END","THEN CASE WHEN $s=4 THEN 0 ELSE $s END ELSE s END,cancelled=CASE WHEN $field='status' THEN $s=4 ELSE cancelled END")
fields.push('cancelled','extra_tags')
let f=fields.filter(k=>k!=='deleted')
const param=k=>k==='extra_tags'?extras:k==='s'?'CASE WHEN $s=4 THEN 0 ELSE $s END':k==='cancelled'?'($s=4)':'$'+k
q.create="INSERT INTO tasks("+f+",actor) SELECT "+f.map(param)+","+uid+" WHERE "+write+" AND "+ok+" RETURNING id"
q.update="UPDATE tasks SET new_comment=$comment,"+f.map(k=>k+'='+(k==='extra_tags'?"CASE WHEN $extra_tags IS NULL AND t=$t THEN extra_tags ELSE "+extras+" END":param(k)))+",actor="+uid+",rev=rev+1 WHERE deleted=0 AND "+where+" AND "+ok+" AND "+acyclic+" RETURNING id"
q.move="UPDATE tasks SET s=CASE WHEN $s=4 THEN 0 ELSE $s END,cancelled=($s=4),actor="+uid+",rev=rev+1 WHERE deleted=0 AND "+where+" AND $s IN (0,1,2,3,4) RETURNING id"
q.delete="UPDATE tasks SET deleted=1,actor="+uid+",rev=rev+1 WHERE deleted=0 AND "+where+" RETURNING id"
q.comment="INSERT INTO task_comments(task,uid,body) SELECT id,"+uid+",trim($body) FROM tasks WHERE id=$id AND deleted=0 AND project IN("+projects+") AND "+write+" AND length(trim($body)) BETWEEN 1 AND 5000 RETURNING id"
q.logs="SELECT l.id,l.action,l.actor,l.stamp,l.task,t.rev,l.snapshot FROM activity_logs l JOIN tasks t ON t.id=l.task WHERE l.space=$space AND "+owner+" ORDER BY l.id DESC LIMIT 100"
q.restore="UPDATE tasks SET ("+fields+",actor,rev)=(SELECT "+fields.map(k=>k==='extra_tags'?"coalesce(snapshot->>'extra_tags','[]')":k==='cancelled'?"coalesce((snapshot->>'s')=4,0)":k==='s'?"CASE WHEN snapshot->>'s'=4 THEN 0 ELSE snapshot->>'s' END":k==='assignee_id'?"(SELECT uid FROM workspace_members WHERE space=$space AND uid=(snapshot->>'assignee_id'))":"snapshot->>'"+k+"'")+","+uid+",tasks.rev+1 FROM activity_logs WHERE id=$log) WHERE "+where+" AND "+owner+" AND EXISTS(SELECT 1 FROM activity_logs WHERE space=$space AND task=$id AND id=$log) RETURNING id"
q.oldHistory="SELECT rev,actor,stamp FROM history WHERE space=$space AND "+owner+" ORDER BY rev DESC"
q.oldSnapshot="SELECT body FROM history WHERE space=$space AND rev=$rev AND "+owner
q.cleanup="DELETE FROM sessions WHERE expires<=unixepoch()"
q.cleanAttempts="DELETE FROM attempts WHERE until_at<=unixepoch()"
q.keys="SELECT id,label,scope,expires FROM api_keys WHERE uid="+uid+" AND space=$space AND expires>unixepoch()"
q.issue="INSERT INTO api_keys(uid,space,label,token,scope,expires) SELECT "+uid+",$space,$label,$secret,$scope,unixepoch()+7776000 WHERE EXISTS("+member+") AND length($label) BETWEEN 1 AND 48 AND ($scope='read' OR ($scope='write' AND "+write+")) ON CONFLICT DO NOTHING RETURNING id"
q.pair=q.issue.replace('$secret',"(SELECT identity FROM pair_codes WHERE code=$code AND until_at>unixepoch())").replace('WHERE EXISTS','WHERE EXISTS(SELECT 1 FROM pair_codes WHERE code=$code AND until_at>unixepoch()) AND EXISTS')
q.code="INSERT INTO pair_codes VALUES($identity,$code,unixepoch()+600) ON CONFLICT(identity) DO UPDATE SET code=excluded.code,until_at=excluded.until_at RETURNING code"
q.revoke="DELETE FROM api_keys WHERE uid="+uid+" AND space=$space AND id=$id RETURNING id"
q.grant="SELECT k.space,k.scope FROM api_keys k JOIN workspace_members m ON m.space=k.space AND m.uid=k.uid WHERE k.token=$secret AND k.expires>unixepoch()"
q.schedule="UPDATE tasks SET start=$start,due=$due,actor="+uid+",rev=rev+1 WHERE deleted=0 AND "+where+" AND "+dates+" RETURNING id,rev"
q.estimate="UPDATE tasks SET hours=NULL,days=$days,actor="+uid+",rev=rev+1 WHERE deleted=0 AND "+where+" AND typeof($days)='integer' AND $days BETWEEN 1 AND 30 RETURNING id,rev"
for(let [name,k] of Object.entries({list_cycles:'cycles',list_labels:'labels',estimate_task:'estimate',list_projects:'projects',list_members:'members',list_tasks:'tasks',create_task:'create',change_status:'move',schedule_task:'schedule',add_comment:'comment'})){
let read=name.startsWith('list_')
let who="(SELECT uid FROM api_keys WHERE token=$secret AND space=$space AND expires>unixepoch()"+(read?'':" AND scope='write'")+")"
let query=q[k].replaceAll(uid,who)
if(k==='tasks')query=query.replace('ORDER BY id DESC','AND ($before IS NULL OR id<$before) AND ($project IS NULL OR project=$project) ORDER BY id DESC LIMIT 100')
q['ext_'+name]=query}
const changed="SELECT task FROM task_sync WHERE seq>$since"
q.cursor="SELECT coalesce(max(seq),0) AS n FROM task_sync JOIN tasks ON task=tasks.id WHERE project IN("+projects+") AND EXISTS("+member+")"
q.delta=q.tasks.replace("deleted=0","id IN("+changed+")").replace("SELECT id,","SELECT deleted,id,")
q.deltaComments=q.comments.replace("t.deleted=0","t.deleted=0 AND c.task IN("+changed+")")
for(let [k,v] of Object.entries(q))q[k]=v.replace(/\$(\w+)/g,(_,n)=>"json_extract(?1,'$."+n+"')")
fs.writeFileSync('queries.json',JSON.stringify(q,null,2))

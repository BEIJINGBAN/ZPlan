CREATE TABLE users(id INTEGER PRIMARY KEY,login TEXT UNIQUE COLLATE NOCASE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,digest TEXT NOT NULL,legacy TEXT UNIQUE);
--> statement-breakpoint
CREATE TABLE sessions(token TEXT PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE attempts(bucket TEXT PRIMARY KEY,n INTEGER NOT NULL,until_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE workspaces(id TEXT PRIMARY KEY,title TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE workspace_members(space TEXT REFERENCES workspaces(id),uid INTEGER REFERENCES users(id),role TEXT CHECK(role IN ('owner','edit','view')),PRIMARY KEY(space,uid));
--> statement-breakpoint
CREATE TABLE invitations(id INTEGER PRIMARY KEY,space TEXT,uid INTEGER,role TEXT,UNIQUE(space,uid));
--> statement-breakpoint
CREATE TABLE projects(id INTEGER PRIMARY KEY,space TEXT NOT NULL REFERENCES workspaces(id),name TEXT NOT NULL,legacy_idx INTEGER,UNIQUE(space,legacy_idx));
--> statement-breakpoint
CREATE TABLE task_labels(id INTEGER PRIMARY KEY,name TEXT UNIQUE);
--> statement-breakpoint
CREATE TABLE tasks(id INTEGER PRIMARY KEY,project INTEGER NOT NULL REFERENCES projects(id),title TEXT NOT NULL,note TEXT DEFAULT '',s INTEGER CHECK(s BETWEEN 0 AND 3),t INTEGER REFERENCES task_labels(id),r INTEGER CHECK(r BETWEEN 0 AND 3),assignee_id INTEGER REFERENCES users(id),due TEXT DEFAULT '',rev INTEGER DEFAULT 1,actor INTEGER,deleted INTEGER DEFAULT 0,legacy_id INTEGER,new_comment TEXT);
--> statement-breakpoint
CREATE TABLE task_comments(id INTEGER PRIMARY KEY,task INTEGER REFERENCES tasks(id),uid INTEGER,body TEXT,stamp TEXT DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE activity_logs(id INTEGER PRIMARY KEY,space TEXT,actor INTEGER,task INTEGER,action TEXT,stamp TEXT DEFAULT CURRENT_TIMESTAMP,snapshot TEXT);
--> statement-breakpoint
CREATE INDEX task_project ON tasks(project);
--> statement-breakpoint
CREATE INDEX comment_task ON task_comments(task);
--> statement-breakpoint
CREATE INDEX log_space ON activity_logs(space,id);
--> statement-breakpoint
CREATE TRIGGER onboard AFTER INSERT ON users BEGIN
INSERT OR IGNORE INTO task_labels VALUES(0,'产品'),(1,'设计'),(2,'前端'),(3,'后端'),(4,'缺陷'),(5,'文档');
INSERT OR IGNORE INTO workspaces SELECT space,'原工作区' FROM accounts WHERE id=NEW.legacy;
INSERT INTO workspaces SELECT 'u'||NEW.id,NEW.name||' 的工作区' WHERE NEW.legacy IS NULL;
INSERT INTO workspace_members SELECT space,NEW.id,role FROM accounts WHERE id=NEW.legacy;
INSERT INTO workspace_members SELECT 'u'||NEW.id,NEW.id,'owner' WHERE NEW.legacy IS NULL;
DELETE FROM accounts WHERE id=NEW.legacy;
END;
--> statement-breakpoint
CREATE TRIGGER import_space AFTER INSERT ON workspaces BEGIN
INSERT INTO projects(space,name,legacy_idx) SELECT NEW.id,CAST(j.value AS TEXT),j.key FROM boards b,json_each(b.body,'$.projects') j WHERE b.space=NEW.id;
INSERT INTO projects(space,name,legacy_idx) SELECT NEW.id,'我的项目',0 WHERE NOT EXISTS(SELECT 1 FROM projects WHERE space=NEW.id);
INSERT INTO tasks(project,title,note,s,t,r,due,legacy_id)
SELECT p.id,j.value->>'title',coalesce(j.value->>'note',''),j.value->>'s',j.value->>'t',j.value->>'r',coalesce(j.value->>'due',''),j.value->>'id'
FROM boards b,json_each(b.body,'$.tasks') j JOIN projects p ON p.space=b.space AND p.legacy_idx=j.value->>'p' WHERE b.space=NEW.id;
INSERT INTO task_comments(task,body) SELECT t.id,c.value FROM boards b,json_each(b.body,'$.tasks') j,json_each(j.value,'$.comments') c JOIN tasks t ON t.legacy_id=j.value->>'id' JOIN projects p ON t.project=p.id AND p.space=b.space WHERE b.space=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER member_added AFTER INSERT ON workspace_members BEGIN
DELETE FROM invitations WHERE space=NEW.space AND uid=NEW.uid;
END;
--> statement-breakpoint
CREATE TRIGGER member_removed AFTER DELETE ON workspace_members BEGIN
UPDATE tasks SET assignee_id=NULL,rev=rev+1,actor=(SELECT uid FROM workspace_members WHERE space=OLD.space AND role='owner') WHERE assignee_id=OLD.uid AND project IN (SELECT id FROM projects WHERE space=OLD.space);
END;
--> statement-breakpoint
CREATE TRIGGER changed_password AFTER UPDATE OF digest ON users BEGIN
DELETE FROM sessions WHERE uid=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER task_note AFTER UPDATE OF new_comment ON tasks WHEN length(trim(NEW.new_comment))>0 BEGIN
INSERT INTO task_comments(task,uid,body) VALUES(NEW.id,NEW.actor,NEW.new_comment);
END;
-- generated
--> statement-breakpoint
CREATE TRIGGER log_INSERT AFTER INSERT ON tasks BEGIN
INSERT INTO activity_logs(space,actor,task,action,snapshot) SELECT space,NEW.actor,NEW.id,'创建',json_object('project',NEW.project,'title',NEW.title,'note',NEW.note,'s',NEW.s,'t',NEW.t,'r',NEW.r,'assignee_id',NEW.assignee_id,'due',NEW.due,'deleted',NEW.deleted) FROM projects WHERE id=NEW.project;
DELETE FROM activity_logs WHERE task=NEW.id AND id <= (SELECT id FROM activity_logs WHERE task=NEW.id ORDER BY id DESC LIMIT 1 OFFSET 30);
END;
--> statement-breakpoint
CREATE TRIGGER log_UPDATE AFTER UPDATE ON tasks BEGIN
INSERT INTO activity_logs(space,actor,task,action,snapshot) SELECT space,NEW.actor,NEW.id,CASE WHEN NEW.deleted THEN '删除' WHEN OLD.deleted THEN '恢复' WHEN OLD.s!=NEW.s THEN '变更状态' ELSE '更新' END,json_object('project',NEW.project,'title',NEW.title,'note',NEW.note,'s',NEW.s,'t',NEW.t,'r',NEW.r,'assignee_id',NEW.assignee_id,'due',NEW.due,'deleted',NEW.deleted) FROM projects WHERE id=NEW.project;
DELETE FROM activity_logs WHERE task=NEW.id AND id <= (SELECT id FROM activity_logs WHERE task=NEW.id ORDER BY id DESC LIMIT 1 OFFSET 30);
END;

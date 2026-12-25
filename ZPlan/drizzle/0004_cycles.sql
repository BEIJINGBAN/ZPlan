CREATE TABLE cycles(id INTEGER PRIMARY KEY AUTOINCREMENT,project INTEGER NOT NULL REFERENCES projects(id),name TEXT NOT NULL COLLATE NOCASE,start TEXT NOT NULL,due TEXT NOT NULL,rev INTEGER DEFAULT 1,UNIQUE(project,name));
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN cycle_id INTEGER REFERENCES cycles(id);
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN parent_id INTEGER REFERENCES tasks(id);
--> statement-breakpoint
CREATE INDEX task_parent_index ON tasks(parent_id);
--> statement-breakpoint
CREATE INDEX task_cycle_index ON tasks(cycle_id);
--> statement-breakpoint
CREATE TRIGGER log_relations AFTER INSERT ON activity_logs BEGIN
UPDATE activity_logs SET snapshot=json_set(snapshot,'$.cycle_id',(SELECT cycle_id FROM tasks WHERE id=NEW.task),'$.parent_id',(SELECT parent_id FROM tasks WHERE id=NEW.task)) WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER validate_links BEFORE UPDATE OF parent_id,cycle_id,project ON tasks BEGIN
SELECT RAISE(ABORT,'Invalid project cycle') WHERE NEW.cycle_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM cycles WHERE id=NEW.cycle_id AND project=NEW.project);
SELECT RAISE(ABORT,'Invalid parent') WHERE NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM tasks WHERE id=NEW.parent_id AND project=NEW.project AND deleted=0);
SELECT RAISE(ABORT,'Circular parent') WHERE NEW.parent_id IS NOT NULL AND EXISTS(WITH RECURSIVE ancestors(id) AS (SELECT NEW.parent_id UNION SELECT t.parent_id FROM tasks t JOIN ancestors a ON a.id=t.id WHERE t.parent_id IS NOT NULL) SELECT 1 FROM ancestors WHERE id=NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER free_children AFTER UPDATE OF deleted,project ON tasks WHEN NEW.deleted=1 OR NEW.project!=OLD.project BEGIN
UPDATE tasks SET parent_id=NULL,rev=rev+1,actor=NEW.actor WHERE parent_id=NEW.id AND deleted=0;
END;

ALTER TABLE tasks ADD COLUMN cancelled INTEGER NOT NULL DEFAULT 0 CHECK(cancelled IN (0,1));
--> statement-breakpoint
CREATE TABLE task_sync(seq INTEGER PRIMARY KEY AUTOINCREMENT,task INTEGER NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TRIGGER sync_create AFTER INSERT ON tasks BEGIN
INSERT INTO task_sync(task) VALUES(NEW.id) ON CONFLICT(task) DO UPDATE SET seq=excluded.seq;
END;
--> statement-breakpoint
CREATE TRIGGER sync_update AFTER UPDATE ON tasks BEGIN
INSERT INTO task_sync(task) VALUES(NEW.id) ON CONFLICT(task) DO UPDATE SET seq=excluded.seq;
END;
--> statement-breakpoint
CREATE TRIGGER sync_comment AFTER INSERT ON task_comments BEGIN
INSERT INTO task_sync(task) VALUES(NEW.task) ON CONFLICT(task) DO UPDATE SET seq=excluded.seq;
END;
--> statement-breakpoint
DROP TRIGGER log_start;
--> statement-breakpoint
CREATE TRIGGER log_start AFTER INSERT ON activity_logs BEGIN
UPDATE activity_logs SET snapshot=json_set(snapshot,'$.s',(SELECT CASE WHEN cancelled THEN 4 ELSE s END FROM tasks WHERE id=NEW.task),'$.hours',(SELECT hours FROM tasks WHERE id=NEW.task),'$.start',coalesce((SELECT start FROM tasks WHERE id=NEW.task),'')) WHERE id=NEW.id;
END;

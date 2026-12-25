ALTER TABLE tasks ADD COLUMN days INTEGER CHECK(days IS NULL OR (typeof(days)='integer' AND days BETWEEN 1 AND 30));
--> statement-breakpoint
CREATE TABLE workspace_labels(space TEXT NOT NULL REFERENCES workspaces(id),id INTEGER NOT NULL,name TEXT NOT NULL COLLATE NOCASE,color TEXT NOT NULL,PRIMARY KEY(space,id),UNIQUE(space,name));
--> statement-breakpoint
CREATE TRIGGER label_slot AFTER INSERT ON workspace_labels WHEN NEW.id>=6 AND NOT EXISTS(SELECT 1 FROM task_labels WHERE id=NEW.id) BEGIN
INSERT INTO task_labels(id,name) VALUES(NEW.id,'slot-'||NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER log_days AFTER INSERT ON activity_logs BEGIN
UPDATE activity_logs SET snapshot=json_set(snapshot,'$.days',(SELECT days FROM tasks WHERE id=NEW.task)) WHERE id=NEW.id;
END;

ALTER TABLE tasks ADD COLUMN extra_tags TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
CREATE TRIGGER log_extra_tags AFTER INSERT ON activity_logs BEGIN
UPDATE activity_logs SET snapshot=json_set(snapshot,'$.extra_tags',json((SELECT extra_tags FROM tasks WHERE id=NEW.task))) WHERE id=NEW.id;
END;

ALTER TABLE tasks ADD COLUMN hours REAL;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN start TEXT DEFAULT '';
--> statement-breakpoint
CREATE TABLE api_keys(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER NOT NULL,space TEXT NOT NULL,label TEXT NOT NULL,token TEXT UNIQUE NOT NULL,scope TEXT CHECK(scope IN('read','write')),expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE pair_codes(identity TEXT PRIMARY KEY,code TEXT UNIQUE,until_at INTEGER);
--> statement-breakpoint
CREATE TRIGGER revoke_access AFTER DELETE ON workspace_members BEGIN
DELETE FROM api_keys WHERE space=OLD.space AND uid=OLD.uid;
END;
--> statement-breakpoint
CREATE TRIGGER revoke_password AFTER UPDATE OF digest ON users BEGIN
DELETE FROM api_keys WHERE uid=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER paired AFTER INSERT ON api_keys BEGIN
DELETE FROM pair_codes WHERE identity=NEW.token;
END;
--> statement-breakpoint
CREATE TRIGGER log_start AFTER INSERT ON activity_logs BEGIN
UPDATE activity_logs SET snapshot=json_set(NEW.snapshot,'$.hours',(SELECT hours FROM tasks WHERE id=NEW.task),'$.start',coalesce((SELECT start FROM tasks WHERE id=NEW.task),'')) WHERE id=NEW.id;
END;

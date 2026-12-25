CREATE TABLE accounts (keyhash TEXT PRIMARY KEY,space TEXT NOT NULL,role TEXT NOT NULL,name TEXT NOT NULL,id TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE boards (space TEXT PRIMARY KEY,rev INTEGER NOT NULL,body TEXT NOT NULL,actor TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE history (space TEXT NOT NULL,rev INTEGER NOT NULL,actor TEXT NOT NULL,stamp TEXT DEFAULT CURRENT_TIMESTAMP,body TEXT NOT NULL,PRIMARY KEY(space,rev));
--> statement-breakpoint
CREATE TRIGGER board_log AFTER UPDATE ON boards BEGIN INSERT INTO history(space,rev,actor,body) VALUES(NEW.space,NEW.rev,NEW.actor,NEW.body); DELETE FROM history WHERE space=NEW.space AND rev<=NEW.rev-30; END;

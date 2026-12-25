ALTER TABLE users ADD COLUMN first_space TEXT;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN initial_role TEXT CHECK(initial_role IN ('edit','view'));
--> statement-breakpoint
ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TRIGGER created_member AFTER INSERT ON users WHEN NEW.first_space IS NOT NULL BEGIN
INSERT INTO workspace_members(space,uid,role) VALUES(NEW.first_space,NEW.id,NEW.initial_role);
END;

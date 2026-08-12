CREATE INDEX `room_participants_user_id_idx` ON `room_participants` (`user_id`);--> statement-breakpoint
CREATE INDEX `rooms_admin_user_id_idx` ON `rooms` (`admin_user_id`);--> statement-breakpoint
CREATE INDEX `story_vote_snapshots_user_id_idx` ON `story_vote_snapshots` (`user_id`);
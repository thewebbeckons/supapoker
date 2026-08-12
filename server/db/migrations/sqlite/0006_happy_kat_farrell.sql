CREATE TABLE `room_creation_rate_limits` (
	`user_id` text PRIMARY KEY NOT NULL,
	`window_started_at` integer NOT NULL,
	`count` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `room_participants_user_id_idx` ON `room_participants` (`user_id`);--> statement-breakpoint
CREATE INDEX `rooms_admin_user_id_idx` ON `rooms` (`admin_user_id`);--> statement-breakpoint
CREATE TRIGGER `enforce_room_owner_limit`
BEFORE INSERT ON `rooms`
WHEN (
	SELECT COUNT(*) FROM `rooms` WHERE `admin_user_id` = NEW.`admin_user_id`
) >= 20
BEGIN
	SELECT RAISE(ABORT, 'ROOM_OWNER_LIMIT');
END;--> statement-breakpoint
CREATE TRIGGER `enforce_room_story_limit`
BEFORE INSERT ON `stories`
WHEN (
	SELECT COUNT(*) FROM `stories` WHERE `room_id` = NEW.`room_id`
) >= 200
BEGIN
	SELECT RAISE(ABORT, 'ROOM_STORY_LIMIT');
END;--> statement-breakpoint
CREATE TRIGGER `enforce_room_participant_limit`
BEFORE INSERT ON `room_participants`
WHEN NOT EXISTS (
	SELECT 1
	FROM `room_participants`
	WHERE `room_id` = NEW.`room_id` AND `user_id` = NEW.`user_id`
)
AND (
	SELECT COUNT(*) FROM `room_participants` WHERE `room_id` = NEW.`room_id`
) >= 50
BEGIN
	SELECT RAISE(ABORT, 'ROOM_PARTICIPANT_LIMIT');
END;

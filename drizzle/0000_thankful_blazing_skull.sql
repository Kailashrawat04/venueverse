CREATE TABLE `reservations` (
	`show_id` text NOT NULL,
	`seat_id` text NOT NULL,
	`owner` text NOT NULL,
	`ticket` text NOT NULL,
	`expires` integer,
	`created` integer NOT NULL,
	PRIMARY KEY(`show_id`, `seat_id`)
);
--> statement-breakpoint
CREATE INDEX `owner_idx` ON `reservations` (`owner`,`ticket`);
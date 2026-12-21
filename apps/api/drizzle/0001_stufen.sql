CREATE TABLE `leiter` (
	`id` integer PRIMARY KEY NOT NULL,
	`stufe_id` integer NOT NULL,
	`pfadiname` text NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	`photo_key` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	FOREIGN KEY (`stufe_id`) REFERENCES `stufe`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `leiter_stufe_idx` ON `leiter` (`stufe_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `stufe` (
	`id` integer PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`sort_order` integer NOT NULL,
	`updated_at` integer,
	`updated_by` text,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stufe_slug_unique` ON `stufe` (`slug`);--> statement-breakpoint
CREATE TABLE `stufe_editors` (
	`user_id` text NOT NULL,
	`stufe_id` integer NOT NULL,
	PRIMARY KEY(`user_id`, `stufe_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`stufe_id`) REFERENCES `stufe`(`id`) ON UPDATE no action ON DELETE cascade
);

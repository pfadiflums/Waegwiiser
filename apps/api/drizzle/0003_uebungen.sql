CREATE TABLE `uebung` (
	`id` integer PRIMARY KEY NOT NULL,
	`stufe_id` integer NOT NULL,
	`date` text NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text NOT NULL,
	`treffpunkt` text DEFAULT '' NOT NULL,
	`schluss` text DEFAULT '' NOT NULL,
	`thema` text DEFAULT '' NOT NULL,
	`mitnehmen` text DEFAULT '' NOT NULL,
	`beschreibung` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`cancel_reason` text,
	`sequence` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	FOREIGN KEY (`stufe_id`) REFERENCES `stufe`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "uebung_status_check" CHECK("uebung"."status" in ('draft', 'published', 'cancelled')),
	CONSTRAINT "uebung_times_check" CHECK("uebung"."end_time" > "uebung"."start_time")
);
--> statement-breakpoint
CREATE INDEX `uebung_stufe_date_idx` ON `uebung` (`stufe_id`,`date`);--> statement-breakpoint
ALTER TABLE `stufe` ADD `short_name` text DEFAULT '' NOT NULL;
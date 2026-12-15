PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_expense_splits` (
	`id` text PRIMARY KEY NOT NULL,
	`expense_id` text NOT NULL,
	`user_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`weight` real,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_expense_splits`("id", "expense_id", "user_id", "amount_cents", "weight") SELECT "id", "expense_id", "user_id", "amount_cents", "weight" FROM `expense_splits`;--> statement-breakpoint
DROP TABLE `expense_splits`;--> statement-breakpoint
ALTER TABLE `__new_expense_splits` RENAME TO `expense_splits`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `expense_splits_user_idx` ON `expense_splits` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `expense_splits_expense_user_unq` ON `expense_splits` (`expense_id`,`user_id`);
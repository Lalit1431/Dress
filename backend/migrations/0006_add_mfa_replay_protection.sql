-- Section 1.3: Add atomic TOTP replay protection column to users
ALTER TABLE `users` ADD COLUMN `mfa_last_verified_step` integer;

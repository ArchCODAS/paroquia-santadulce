ALTER TABLE `Member` ADD COLUMN `userId` VARCHAR(191) NULL;

UPDATE `Member` AS m
INNER JOIN `User` AS u ON u.`email` = m.`email` AND u.`role` = 'MEMBER'
SET m.`userId` = u.`id`
WHERE m.`userId` IS NULL;

CREATE UNIQUE INDEX `Member_userId_key` ON `Member`(`userId`);
ALTER TABLE `Member` ADD CONSTRAINT `Member_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `User`
  ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL,
  ADD COLUMN `verificationCodeHash` VARCHAR(191) NULL,
  ADD COLUMN `verificationExpiresAt` DATETIME(3) NULL,
  ADD COLUMN `verificationAttempts` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `passwordResetHash` VARCHAR(191) NULL,
  ADD COLUMN `passwordResetExpiresAt` DATETIME(3) NULL,
  ADD COLUMN `sessionVersion` INTEGER NOT NULL DEFAULT 0;

CREATE TABLE `AuthThrottle` (
  `key` VARCHAR(191) NOT NULL,
  `failures` INTEGER NOT NULL DEFAULT 0,
  `lockUntil` DATETIME(3) NULL,
  `lastAttemptAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE `User` SET `emailVerifiedAt` = `createdAt` WHERE `role` = 'ADMIN' AND `emailVerifiedAt` IS NULL;

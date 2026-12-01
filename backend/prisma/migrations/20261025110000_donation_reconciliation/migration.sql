-- Generated from the previous and current Prisma datamodels with migrate diff.
-- Backfill references before enforcing NOT NULL so existing rows are preserved.
ALTER TABLE `Donation` DROP FOREIGN KEY `Donation_memberId_fkey`;

ALTER TABLE `Donation`
  ADD COLUMN `cancelReason` VARCHAR(500) NULL,
  ADD COLUMN `confirmedAt` DATETIME(3) NULL,
  ADD COLUMN `confirmedById` VARCHAR(191) NULL,
  ADD COLUMN `donorEmail` VARCHAR(191) NULL,
  ADD COLUMN `donorName` VARCHAR(191) NULL,
  ADD COLUMN `donorPhone` VARCHAR(191) NULL,
  ADD COLUMN `idempotencyKey` VARCHAR(191) NULL,
  ADD COLUMN `reference` VARCHAR(191) NULL,
  MODIFY `memberId` VARCHAR(191) NULL;

UPDATE `Donation` SET `reference` = UUID() WHERE `reference` IS NULL;

ALTER TABLE `Donation`
  MODIFY `reference` VARCHAR(191) NOT NULL;

CREATE UNIQUE INDEX `Donation_reference_key` ON `Donation`(`reference`);
CREATE UNIQUE INDEX `Donation_idempotencyKey_key` ON `Donation`(`idempotencyKey`);
CREATE INDEX `Donation_status_createdAt_idx` ON `Donation`(`status`, `createdAt`);
CREATE INDEX `Donation_kind_status_createdAt_idx` ON `Donation`(`kind`, `status`, `createdAt`);
CREATE INDEX `Donation_kind_status_confirmedAt_idx` ON `Donation`(`kind`, `status`, `confirmedAt`);

ALTER TABLE `Donation`
  ADD CONSTRAINT `Donation_confirmedById_fkey` FOREIGN KEY (`confirmedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `Donation_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `Member`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Permit in-person intentions without a registered requester.
ALTER TABLE `MassIntent` DROP FOREIGN KEY `MassIntent_requesterId_fkey`;
ALTER TABLE `MassIntent` MODIFY COLUMN `requesterId` VARCHAR(191) NULL;
ALTER TABLE `MassIntent` ADD COLUMN `requesterName` VARCHAR(191) NULL;
ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_requesterId_fkey`
  FOREIGN KEY (`requesterId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

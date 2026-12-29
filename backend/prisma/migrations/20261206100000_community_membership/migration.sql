-- Community membership is nullable for legacy records and for faithful who do not yet identify with a community.
ALTER TABLE `Member` ADD COLUMN `communityId` VARCHAR(191) NULL;
CREATE INDEX `Member_communityId_createdAt_idx` ON `Member` (`communityId`, `createdAt`);
ALTER TABLE `Member` ADD CONSTRAINT `Member_communityId_fkey` FOREIGN KEY (`communityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `Donation` ADD COLUMN `originCommunityId` VARCHAR(191) NULL,
  ADD COLUMN `destinationCommunityId` VARCHAR(191) NULL;
CREATE INDEX `Donation_originCommunityId_createdAt_idx` ON `Donation` (`originCommunityId`, `createdAt`);
CREATE INDEX `Donation_destinationCommunityId_createdAt_idx` ON `Donation` (`destinationCommunityId`, `createdAt`);
ALTER TABLE `Donation` ADD CONSTRAINT `Donation_originCommunityId_fkey` FOREIGN KEY (`originCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `Donation` ADD CONSTRAINT `Donation_destinationCommunityId_fkey` FOREIGN KEY (`destinationCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `CommunityTransferRequest` (
  `id` VARCHAR(191) NOT NULL,
  `memberId` VARCHAR(191) NOT NULL,
  `requesterId` VARCHAR(191) NOT NULL,
  `fromCommunityId` VARCHAR(191) NULL,
  `toCommunityId` VARCHAR(191) NOT NULL,
  `status` ENUM('PENDING','APPROVED','REFUSED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  `reason` VARCHAR(1000) NULL,
  `administrativeNote` VARCHAR(2000) NULL,
  `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `decidedAt` DATETIME(3) NULL,
  `decidedById` VARCHAR(191) NULL,
  PRIMARY KEY (`id`),
  INDEX `CommunityTransferRequest_memberId_status_requestedAt_idx` (`memberId`, `status`, `requestedAt`),
  INDEX `CommunityTransferRequest_toCommunityId_status_requestedAt_idx` (`toCommunityId`, `status`, `requestedAt`),
  CONSTRAINT `CommunityTransferRequest_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `Member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `CommunityTransferRequest_requesterId_fkey` FOREIGN KEY (`requesterId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `CommunityTransferRequest_fromCommunityId_fkey` FOREIGN KEY (`fromCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `CommunityTransferRequest_toCommunityId_fkey` FOREIGN KEY (`toCommunityId`) REFERENCES `Community`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `CommunityTransferRequest_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CommunityMembershipHistory` (
  `id` VARCHAR(191) NOT NULL,
  `memberId` VARCHAR(191) NOT NULL,
  `fromCommunityId` VARCHAR(191) NULL,
  `toCommunityId` VARCHAR(191) NULL,
  `changedById` VARCHAR(191) NULL,
  `reason` VARCHAR(1000) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `CommunityMembershipHistory_memberId_createdAt_idx` (`memberId`, `createdAt`),
  INDEX `CommunityMembershipHistory_toCommunityId_createdAt_idx` (`toCommunityId`, `createdAt`),
  CONSTRAINT `CommunityMembershipHistory_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `Member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `CommunityMembershipHistory_fromCommunityId_fkey` FOREIGN KEY (`fromCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `CommunityMembershipHistory_toCommunityId_fkey` FOREIGN KEY (`toCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `CommunityMembershipHistory_changedById_fkey` FOREIGN KEY (`changedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
-- A nullable location preserves the records created before the communities module.
ALTER TABLE `AgendaEvent` ADD COLUMN `cancelled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `communityId` VARCHAR(191) NULL,
    ADD COLUMN `externalAddress` VARCHAR(500) NULL,
    ADD COLUMN `externalName` VARCHAR(191) NULL,
    ADD COLUMN `kind` ENUM('MASS', 'CELEBRATION', 'NOVENA', 'ADORATION', 'PASTORAL', 'FORMATION', 'FEAST', 'OTHER') NOT NULL DEFAULT 'OTHER';

-- CreateTable
CREATE TABLE `Community` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `type` ENUM('MATRIX', 'CHURCH', 'CHAPEL', 'OTHER') NOT NULL,
    `matrixKey` INTEGER NULL,
    `status` ENUM('ACTIVE', 'INACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
    `published` BOOLEAN NOT NULL DEFAULT false,
    `patron` VARCHAR(191) NULL,
    `feastDate` VARCHAR(5) NULL,
    `summary` VARCHAR(500) NULL,
    `history` TEXT NULL,
    `postalCode` VARCHAR(9) NULL,
    `street` VARCHAR(191) NULL,
    `streetNumber` VARCHAR(30) NULL,
    `complement` VARCHAR(191) NULL,
    `district` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `state` VARCHAR(2) NULL,
    `latitude` DOUBLE NULL,
    `longitude` DOUBLE NULL,
    `mapUrl` VARCHAR(2048) NULL,
    `phone` VARCHAR(32) NULL,
    `whatsapp` VARCHAR(32) NULL,
    `email` VARCHAR(191) NULL,
    `officeHours` TEXT NULL,
    `additionalInfo` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Community_slug_key`(`slug`),
    UNIQUE INDEX `Community_matrixKey_key`(`matrixKey`),
    INDEX `Community_status_published_name_idx`(`status`, `published`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CommunityImage` (
    `id` VARCHAR(191) NOT NULL,
    `communityId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `url` VARCHAR(2048) NOT NULL,
    `alt` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `CommunityImage_communityId_position_key`(`communityId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CommunityMassSchedule` (
    `id` VARCHAR(191) NOT NULL,
    `communityId` VARCHAR(191) NOT NULL,
    `weekday` INTEGER NOT NULL,
    `time` CHAR(5) NOT NULL,
    `frequency` ENUM('WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'OTHER') NOT NULL,
    `notes` VARCHAR(500) NULL,
    `validFrom` DATE NULL,
    `validUntil` DATE NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,

    INDEX `CommunityMassSchedule_communityId_weekday_time_idx`(`communityId`, `weekday`, `time`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `AgendaEvent_communityId_published_startsAt_idx` ON `AgendaEvent`(`communityId`, `published`, `startsAt`);

-- CreateIndex
CREATE INDEX `AgendaEvent_kind_published_startsAt_idx` ON `AgendaEvent`(`kind`, `published`, `startsAt`);

-- AddForeignKey
ALTER TABLE `AgendaEvent` ADD CONSTRAINT `AgendaEvent_communityId_fkey` FOREIGN KEY (`communityId`) REFERENCES `Community`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CommunityImage` ADD CONSTRAINT `CommunityImage_communityId_fkey` FOREIGN KEY (`communityId`) REFERENCES `Community`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CommunityMassSchedule` ADD CONSTRAINT `CommunityMassSchedule_communityId_fkey` FOREIGN KEY (`communityId`) REFERENCES `Community`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `Community`
    ADD CONSTRAINT `Community_single_matrix_key` CHECK ((`type` = 'MATRIX' AND (`matrixKey` <=> 1)) OR (`type` <> 'MATRIX' AND `matrixKey` IS NULL)),
    ADD CONSTRAINT `Community_active_public` CHECK (`status` = 'ACTIVE' OR `published` = FALSE),
    ADD CONSTRAINT `Community_coordinates` CHECK ((`latitude` IS NULL AND `longitude` IS NULL) OR (`latitude` IS NOT NULL AND `longitude` IS NOT NULL AND `latitude` BETWEEN -90 AND 90 AND `longitude` BETWEEN -180 AND 180));

ALTER TABLE `AgendaEvent`
    ADD CONSTRAINT `AgendaEvent_external_location_pair` CHECK ((`externalName` IS NULL AND `externalAddress` IS NULL) OR (`externalName` IS NOT NULL AND `externalAddress` IS NOT NULL)),
    ADD CONSTRAINT `AgendaEvent_cancelled_private` CHECK (`cancelled` = FALSE OR `published` = FALSE);

ALTER TABLE `CommunityMassSchedule`
    ADD CONSTRAINT `CommunityMassSchedule_weekday` CHECK (`weekday` BETWEEN 0 AND 6),
    ADD CONSTRAINT `CommunityMassSchedule_period` CHECK (`validFrom` IS NULL OR `validUntil` IS NULL OR `validFrom` <= `validUntil`);


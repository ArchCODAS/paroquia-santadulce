-- CreateTable
CREATE TABLE `PublicationCategory` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PublicationCategory_slug_key`(`slug`),
    INDEX `PublicationCategory_archived_name_idx`(`archived`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Publication` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `subtitle` VARCHAR(240) NULL,
    `summary` VARCHAR(500) NULL,
    `content` JSON NOT NULL,
    `type` ENUM('NEWS', 'NOTICE') NOT NULL,
    `status` ENUM('DRAFT', 'SCHEDULED', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `importance` ENUM('INFO', 'IMPORTANT', 'URGENT') NOT NULL DEFAULT 'INFO',
    `categoryId` VARCHAR(191) NULL,
    `communityId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `authorName` VARCHAR(120) NULL,
    `createdById` VARCHAR(191) NULL,
    `updatedById` VARCHAR(191) NULL,
    `publishAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `featured` BOOLEAN NOT NULL DEFAULT false,
    `pinned` BOOLEAN NOT NULL DEFAULT false,
    `coverUrl` VARCHAR(2048) NULL,
    `coverAlt` VARCHAR(191) NULL,
    `coverCaption` VARCHAR(240) NULL,
    `coverCredit` VARCHAR(120) NULL,
    `gallery` JSON NOT NULL,
    `seoTitle` VARCHAR(70) NULL,
    `seoDescription` VARCHAR(170) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Publication_slug_key`(`slug`),
    INDEX `Publication_status_publishAt_expiresAt_idx`(`status`, `publishAt`, `expiresAt`),
    INDEX `Publication_categoryId_status_publishAt_idx`(`categoryId`, `status`, `publishAt`),
    INDEX `Publication_communityId_status_publishAt_idx`(`communityId`, `status`, `publishAt`),
    INDEX `Publication_type_status_publishAt_idx`(`type`, `status`, `publishAt`),
    INDEX `Publication_featured_status_publishAt_idx`(`featured`, `status`, `publishAt`),
    INDEX `Publication_updatedAt_idx`(`updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PublicationMedia` (
    `id` VARCHAR(191) NOT NULL,
    `bytes` MEDIUMBLOB NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PublicationMedia_createdById_createdAt_idx`(`createdById`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PublicationMediaLink` (
    `publicationId` VARCHAR(191) NOT NULL,
    `mediaId` VARCHAR(191) NOT NULL,

    INDEX `PublicationMediaLink_mediaId_idx`(`mediaId`),
    PRIMARY KEY (`publicationId`, `mediaId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Publication` ADD CONSTRAINT `Publication_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `PublicationCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Publication` ADD CONSTRAINT `Publication_communityId_fkey` FOREIGN KEY (`communityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Publication` ADD CONSTRAINT `Publication_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `AgendaEvent`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Publication` ADD CONSTRAINT `Publication_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Publication` ADD CONSTRAINT `Publication_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PublicationMedia` ADD CONSTRAINT `PublicationMedia_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PublicationMediaLink` ADD CONSTRAINT `PublicationMediaLink_publicationId_fkey` FOREIGN KEY (`publicationId`) REFERENCES `Publication`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PublicationMediaLink` ADD CONSTRAINT `PublicationMediaLink_mediaId_fkey` FOREIGN KEY (`mediaId`) REFERENCES `PublicationMedia`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


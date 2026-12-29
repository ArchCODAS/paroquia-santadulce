-- Rules on agenda occurrences
ALTER TABLE `AgendaEvent`
    ADD COLUMN `acceptsIntentions` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `intentionsDeadline` DATETIME(3) NULL,
    ADD COLUMN `intentionLimit` INTEGER NULL,
    ADD COLUMN `intentionsAutoConfirm` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE `IntentCategory` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `IntentCategory_slug_key`(`slug`),
    INDEX `IntentCategory_active_name_idx`(`active`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MassIntent` (
    `id` VARCHAR(191) NOT NULL,
    `protocol` VARCHAR(40) NOT NULL,
    `requesterId` VARCHAR(191) NOT NULL,
    `requesterCommunityId` VARCHAR(191) NULL,
    `celebrationCommunityId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING','UNDER_REVIEW','CONFIRMED','CELEBRATED','REFUSED','CANCELLED') NOT NULL DEFAULT 'PENDING',
    `personNames` VARCHAR(500) NOT NULL,
    `description` TEXT NULL,
    `observations` VARCHAR(1000) NULL,
    `secretaryNotes` VARCHAR(2000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `changedById` VARCHAR(191) NULL,
    UNIQUE INDEX `MassIntent_protocol_key`(`protocol`),
    INDEX `MassIntent_requesterId_createdAt_idx`(`requesterId`, `createdAt`),
    INDEX `MassIntent_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `MassIntent_eventId_status_idx`(`eventId`, `status`),
    INDEX `MassIntent_celebrationCommunityId_status_idx`(`celebrationCommunityId`, `status`),
    INDEX `MassIntent_categoryId_status_idx`(`categoryId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MassIntentHistory` (
    `id` VARCHAR(191) NOT NULL,
    `intentId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `fromStatus` ENUM('PENDING','UNDER_REVIEW','CONFIRMED','CELEBRATED','REFUSED','CANCELLED') NULL,
    `toStatus` ENUM('PENDING','UNDER_REVIEW','CONFIRMED','CELEBRATED','REFUSED','CANCELLED') NOT NULL,
    `note` VARCHAR(2000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `MassIntentHistory_intentId_createdAt_idx`(`intentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Notification` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `intentId` VARCHAR(191) NULL,
    `type` VARCHAR(80) NOT NULL,
    `message` VARCHAR(500) NOT NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `Notification_userId_readAt_createdAt_idx`(`userId`, `readAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_requesterId_fkey` FOREIGN KEY (`requesterId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_requesterCommunityId_fkey` FOREIGN KEY (`requesterCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_celebrationCommunityId_fkey` FOREIGN KEY (`celebrationCommunityId`) REFERENCES `Community`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `AgendaEvent`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `IntentCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `MassIntent` ADD CONSTRAINT `MassIntent_changedById_fkey` FOREIGN KEY (`changedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `MassIntentHistory` ADD CONSTRAINT `MassIntentHistory_intentId_fkey` FOREIGN KEY (`intentId`) REFERENCES `MassIntent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `MassIntentHistory` ADD CONSTRAINT `MassIntentHistory_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_intentId_fkey` FOREIGN KEY (`intentId`) REFERENCES `MassIntent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

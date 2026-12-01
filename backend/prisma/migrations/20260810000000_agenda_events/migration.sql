CREATE TABLE `AgendaEvent` (
  `id` VARCHAR(191) NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `celebrant` VARCHAR(191) NOT NULL,
  `notes` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `AgendaEvent_startsAt_idx`(`startsAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

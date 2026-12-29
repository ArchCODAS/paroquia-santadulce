ALTER TABLE `User`
  MODIFY `role` ENUM('ADMIN', 'MEMBER', 'SECRETARY')
  NOT NULL DEFAULT 'MEMBER';

CREATE INDEX `User_role_createdAt_idx`
  ON `User` (`role`, `createdAt`);

-- Existing events were public. Preserve their publication state before changing the default.
ALTER TABLE `AgendaEvent`
  ADD COLUMN `published` BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX `AgendaEvent_published_startsAt_idx`
  ON `AgendaEvent` (`published`, `startsAt`);

ALTER TABLE `AgendaEvent` ALTER COLUMN `published` SET DEFAULT FALSE;

ALTER TABLE `Donation`
  ADD INDEX `Donation_createdAt_idx` (`createdAt`),
  ADD INDEX `Donation_memberId_createdAt_idx` (`memberId`, `createdAt`),
  ADD INDEX `Donation_memberId_kind_status_confirmedAt_idx` (`memberId`, `kind`, `status`, `confirmedAt`);

ALTER TABLE `AuditLog` ADD INDEX `AuditLog_createdAt_idx` (`createdAt`);

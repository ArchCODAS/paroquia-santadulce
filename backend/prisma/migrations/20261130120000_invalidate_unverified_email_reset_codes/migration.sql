-- SMS-only accounts used to be able to request codes to unverified email addresses.
-- Invalidate outstanding legacy challenges before using recovery via verified channels.
UPDATE `User`
SET `passwordResetHash` = NULL, `passwordResetExpiresAt` = NULL
WHERE `phoneVerifiedAt` IS NOT NULL
  AND `emailVerifiedAt` IS NULL
  AND (`passwordResetHash` IS NOT NULL OR `passwordResetExpiresAt` IS NOT NULL);

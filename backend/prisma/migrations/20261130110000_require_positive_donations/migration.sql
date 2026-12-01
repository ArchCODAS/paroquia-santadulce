-- Invalid historical rows require a documented reconciliation before deployment.
-- Do not substitute a new amount or delete a financial record during migration.
ALTER TABLE `Donation` ADD CONSTRAINT `Donation_amount_positive` CHECK (`amount` > 0);

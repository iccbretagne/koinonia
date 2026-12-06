-- Billetterie : purge des réservations de test (spec 099).
ALTER TABLE `ticketing_events` ADD COLUMN `testPurgedAt` DATETIME(3) NULL;

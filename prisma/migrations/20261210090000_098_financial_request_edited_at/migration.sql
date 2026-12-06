-- Demande comptable modifiée par son demandeur tant qu'elle est en attente (spec 098).
ALTER TABLE `financial_requests` ADD COLUMN `editedAt` DATETIME(3) NULL;

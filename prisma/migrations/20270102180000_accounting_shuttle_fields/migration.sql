-- Demandes de la Navette : nature, loueur, litres, kilomètres, restitution de la caution.
ALTER TABLE `financial_requests`
    ADD COLUMN `shuttleNature` VARCHAR(20) NULL,
    ADD COLUMN `shuttleVendor` VARCHAR(100) NULL,
    ADD COLUMN `shuttleLiters` DOUBLE NULL,
    ADD COLUMN `shuttleKm` INTEGER NULL,
    ADD COLUMN `depositReturnedAt` DATETIME(3) NULL,
    ADD COLUMN `depositReturnedAmount` DECIMAL(10, 2) NULL,
    ADD COLUMN `depositReturnedById` VARCHAR(191) NULL,
    ADD COLUMN `depositReturnNote` VARCHAR(500) NULL,
    ADD COLUMN `importedShuttleEntryId` VARCHAR(191) NULL;

CREATE INDEX `financial_requests_churchId_shuttleNature_idx` ON `financial_requests`(`churchId`, `shuttleNature`);
CREATE UNIQUE INDEX `financial_requests_importedShuttleEntryId_key` ON `financial_requests`(`importedShuttleEntryId`);

-- AlterTable
ALTER TABLE `bookshop_cash_sessions` ADD COLUMN `closedByName` VARCHAR(120) NULL,
    ADD COLUMN `openedByName` VARCHAR(120) NULL;

-- AlterTable
ALTER TABLE `bookshop_sales` ADD COLUMN `sellerName` VARCHAR(120) NULL,
    MODIFY `buyerAge` ENUM('UNDER_18', 'AGE_18_25', 'AGE_26_35', 'AGE_36_50', 'AGE_51_65', 'OVER_65', 'YOUNG_ADULT', 'ADULT') NULL;

-- AlterTable
ALTER TABLE `bookshop_cash_movements` ADD COLUMN `createdByName` VARCHAR(120) NULL;

-- AlterTable
ALTER TABLE `bookshop_settings` ADD COLUMN `importReport` JSON NULL,
    ADD COLUMN `importStatus` ENUM('IMPORTING', 'SWITCHED') NULL,
    ADD COLUMN `importedAt` DATETIME(3) NULL,
    ADD COLUMN `switchedAt` DATETIME(3) NULL,
    ADD COLUMN `switchedById` VARCHAR(191) NULL;


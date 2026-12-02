Loaded Prisma config from prisma.config.ts.

-- AlterTable
ALTER TABLE `treasury_categories` MODIFY `system` ENUM('SPECIAL_OFFERING', 'DEPOSIT', 'EXPENSE_REPORTS', 'SHUTTLE', 'BOOKSHOP_IN', 'BOOKSHOP_OUT') NULL;

-- CreateTable
CREATE TABLE `bookshop_settlements` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `originId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `method` ENUM('CASH', 'CARD', 'WERO', 'CHECK', 'TRANSFER', 'OTHER') NOT NULL,
    `treasuryAccountId` VARCHAR(191) NULL,
    `note` TEXT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deletedAt` DATETIME(3) NULL,
    `deletedById` VARCHAR(191) NULL,

    INDEX `bookshop_settlements_churchId_date_idx`(`churchId`, `date`),
    INDEX `bookshop_settlements_originId_idx`(`originId`),
    INDEX `bookshop_settlements_treasuryAccountId_idx`(`treasuryAccountId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_cash_movements` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `type` ENUM('REMIT', 'TOP_UP') NOT NULL,
    `channel` ENUM('CASH', 'WERO') NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `treasuryAccountId` VARCHAR(191) NULL,
    `note` TEXT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deletedAt` DATETIME(3) NULL,
    `deletedById` VARCHAR(191) NULL,

    INDEX `bookshop_cash_movements_churchId_date_idx`(`churchId`, `date`),
    INDEX `bookshop_cash_movements_treasuryAccountId_idx`(`treasuryAccountId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_daily_syncs` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `externalRef` VARCHAR(100) NULL,
    `externalUrl` VARCHAR(500) NULL,
    `note` TEXT NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bookshop_daily_syncs_churchId_date_key`(`churchId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookshop_settlements` ADD CONSTRAINT `bookshop_settlements_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_settlements` ADD CONSTRAINT `bookshop_settlements_originId_fkey` FOREIGN KEY (`originId`) REFERENCES `bookshop_origins`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_settlements` ADD CONSTRAINT `bookshop_settlements_treasuryAccountId_fkey` FOREIGN KEY (`treasuryAccountId`) REFERENCES `treasury_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_settlements` ADD CONSTRAINT `bookshop_settlements_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_movements` ADD CONSTRAINT `bookshop_cash_movements_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_movements` ADD CONSTRAINT `bookshop_cash_movements_treasuryAccountId_fkey` FOREIGN KEY (`treasuryAccountId`) REFERENCES `treasury_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_movements` ADD CONSTRAINT `bookshop_cash_movements_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_daily_syncs` ADD CONSTRAINT `bookshop_daily_syncs_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


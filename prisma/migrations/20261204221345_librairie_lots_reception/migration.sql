-- AlterTable
ALTER TABLE `bookshop_receipts` ADD COLUMN `batchId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `bookshop_receipt_batches` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `originId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `externalRef` VARCHAR(100) NULL,
    `externalUrl` VARCHAR(500) NULL,
    `note` VARCHAR(500) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bookshop_receipt_batches_churchId_date_idx`(`churchId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `bookshop_receipts_batchId_idx` ON `bookshop_receipts`(`batchId`);

-- AddForeignKey
ALTER TABLE `bookshop_receipts` ADD CONSTRAINT `bookshop_receipts_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `bookshop_receipt_batches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipt_batches` ADD CONSTRAINT `bookshop_receipt_batches_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipt_batches` ADD CONSTRAINT `bookshop_receipt_batches_originId_fkey` FOREIGN KEY (`originId`) REFERENCES `bookshop_origins`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipt_batches` ADD CONSTRAINT `bookshop_receipt_batches_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

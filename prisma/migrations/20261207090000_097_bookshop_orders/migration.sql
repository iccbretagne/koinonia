-- AlterTable
ALTER TABLE `bookshop_sales` ADD COLUMN `clientChurchId` VARCHAR(191) NULL,
    MODIFY `sessionId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `bookshop_settings` ADD COLUMN `lowStockThreshold` INTEGER NOT NULL DEFAULT 3;

-- CreateTable
CREATE TABLE `bookshop_catalog_shares` (
    `id` VARCHAR(191) NOT NULL,
    `supplierChurchId` VARCHAR(191) NOT NULL,
    `clientChurchId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,
    `revokedById` VARCHAR(191) NULL,

    INDEX `bookshop_catalog_shares_clientChurchId_idx`(`clientChurchId`),
    UNIQUE INDEX `bookshop_catalog_shares_supplierChurchId_clientChurchId_key`(`supplierChurchId`, `clientChurchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_orders` (
    `id` VARCHAR(191) NOT NULL,
    `supplierChurchId` VARCHAR(191) NOT NULL,
    `clientChurchId` VARCHAR(191) NOT NULL,
    `status` ENUM('DRAFT', 'SENT', 'RECEIVED', 'PREPARING', 'READY', 'DELIVERED', 'SETTLED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `note` VARCHAR(1000) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `sentAt` DATETIME(3) NULL,
    `receivedAt` DATETIME(3) NULL,
    `readyAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `settledAt` DATETIME(3) NULL,
    `settledMethod` ENUM('CASH', 'CARD', 'WERO', 'CHECK', 'TRANSFER', 'OTHER') NULL,
    `cancelledAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `saleId` VARCHAR(191) NULL,
    `anonymizedAt` DATETIME(3) NULL,

    UNIQUE INDEX `bookshop_orders_saleId_key`(`saleId`),
    INDEX `bookshop_orders_supplierChurchId_status_idx`(`supplierChurchId`, `status`),
    INDEX `bookshop_orders_clientChurchId_status_idx`(`clientChurchId`, `status`),
    INDEX `bookshop_orders_closedAt_idx`(`closedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_order_bags` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `fullName` VARCHAR(200) NOT NULL,
    `phone` VARCHAR(40) NULL,
    `label` VARCHAR(60) NOT NULL,

    INDEX `bookshop_order_bags_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `bagId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unavailable` INTEGER NOT NULL DEFAULT 0,

    INDEX `bookshop_order_lines_orderId_idx`(`orderId`),
    INDEX `bookshop_order_lines_bagId_idx`(`bagId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookshop_sales` ADD CONSTRAINT `bookshop_sales_clientChurchId_fkey` FOREIGN KEY (`clientChurchId`) REFERENCES `churches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_catalog_shares` ADD CONSTRAINT `bookshop_catalog_shares_supplierChurchId_fkey` FOREIGN KEY (`supplierChurchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_catalog_shares` ADD CONSTRAINT `bookshop_catalog_shares_clientChurchId_fkey` FOREIGN KEY (`clientChurchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_catalog_shares` ADD CONSTRAINT `bookshop_catalog_shares_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_orders` ADD CONSTRAINT `bookshop_orders_supplierChurchId_fkey` FOREIGN KEY (`supplierChurchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_orders` ADD CONSTRAINT `bookshop_orders_clientChurchId_fkey` FOREIGN KEY (`clientChurchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_orders` ADD CONSTRAINT `bookshop_orders_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_orders` ADD CONSTRAINT `bookshop_orders_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `bookshop_sales`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_order_bags` ADD CONSTRAINT `bookshop_order_bags_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `bookshop_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_order_lines` ADD CONSTRAINT `bookshop_order_lines_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `bookshop_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_order_lines` ADD CONSTRAINT `bookshop_order_lines_bagId_fkey` FOREIGN KEY (`bagId`) REFERENCES `bookshop_order_bags`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_order_lines` ADD CONSTRAINT `bookshop_order_lines_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


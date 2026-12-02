-- CreateTable
CREATE TABLE `bookshop_cash_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `openChurchId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'CLOSED', 'VALIDATED') NOT NULL DEFAULT 'OPEN',
    `openingCash` DECIMAL(10, 2) NOT NULL,
    `openedById` VARCHAR(191) NULL,
    `openedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expectedCash` DECIMAL(10, 2) NULL,
    `countedCash` DECIMAL(10, 2) NULL,
    `discrepancy` DECIMAL(10, 2) NULL,
    `discrepancyReason` VARCHAR(500) NULL,
    `closedById` VARCHAR(191) NULL,
    `closedAt` DATETIME(3) NULL,
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,

    UNIQUE INDEX `bookshop_cash_sessions_openChurchId_key`(`openChurchId`),
    INDEX `bookshop_cash_sessions_churchId_openedAt_idx`(`churchId`, `openedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_sales` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `sellerId` VARCHAR(191) NULL,
    `total` DECIMAL(10, 2) NOT NULL,
    `idempotencyKey` VARCHAR(64) NOT NULL,
    `buyerGender` ENUM('FEMALE', 'MALE') NULL,
    `buyerAge` ENUM('UNDER_18', 'AGE_18_25', 'AGE_26_35', 'AGE_36_50', 'AGE_51_65', 'OVER_65') NULL,
    `buyerStar` BOOLEAN NULL,
    `refundOfId` VARCHAR(191) NULL,
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bookshop_sales_sessionId_idx`(`sessionId`),
    INDEX `bookshop_sales_churchId_createdAt_idx`(`churchId`, `createdAt`),
    UNIQUE INDEX `bookshop_sales_churchId_idempotencyKey_key`(`churchId`, `idempotencyKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_sale_lines` (
    `id` VARCHAR(191) NOT NULL,
    `saleId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` DECIMAL(10, 2) NOT NULL,
    `discountPct` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `total` DECIMAL(10, 2) NOT NULL,
    `refundOfLineId` VARCHAR(191) NULL,

    INDEX `bookshop_sale_lines_saleId_idx`(`saleId`),
    INDEX `bookshop_sale_lines_refundOfLineId_idx`(`refundOfLineId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_sale_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `lineId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `originId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `revenue` DECIMAL(10, 2) NOT NULL,
    `reversePct` DECIMAL(5, 2) NOT NULL,
    `due` DECIMAL(10, 2) NOT NULL,

    INDEX `bookshop_sale_allocations_churchId_bookId_originId_idx`(`churchId`, `bookId`, `originId`),
    INDEX `bookshop_sale_allocations_lineId_idx`(`lineId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_sale_payments` (
    `id` VARCHAR(191) NOT NULL,
    `saleId` VARCHAR(191) NOT NULL,
    `method` ENUM('CASH', 'CARD', 'WERO', 'CHECK', 'TRANSFER', 'OTHER') NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,

    INDEX `bookshop_sale_payments_saleId_idx`(`saleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookshop_cash_sessions` ADD CONSTRAINT `bookshop_cash_sessions_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_sessions` ADD CONSTRAINT `bookshop_cash_sessions_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `events`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_sessions` ADD CONSTRAINT `bookshop_cash_sessions_openedById_fkey` FOREIGN KEY (`openedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_sessions` ADD CONSTRAINT `bookshop_cash_sessions_closedById_fkey` FOREIGN KEY (`closedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_cash_sessions` ADD CONSTRAINT `bookshop_cash_sessions_validatedById_fkey` FOREIGN KEY (`validatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sales` ADD CONSTRAINT `bookshop_sales_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sales` ADD CONSTRAINT `bookshop_sales_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `bookshop_cash_sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sales` ADD CONSTRAINT `bookshop_sales_sellerId_fkey` FOREIGN KEY (`sellerId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sales` ADD CONSTRAINT `bookshop_sales_refundOfId_fkey` FOREIGN KEY (`refundOfId`) REFERENCES `bookshop_sales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sale_lines` ADD CONSTRAINT `bookshop_sale_lines_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `bookshop_sales`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sale_lines` ADD CONSTRAINT `bookshop_sale_lines_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sale_allocations` ADD CONSTRAINT `bookshop_sale_allocations_lineId_fkey` FOREIGN KEY (`lineId`) REFERENCES `bookshop_sale_lines`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sale_allocations` ADD CONSTRAINT `bookshop_sale_allocations_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sale_allocations` ADD CONSTRAINT `bookshop_sale_allocations_originId_fkey` FOREIGN KEY (`originId`) REFERENCES `bookshop_origins`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_sale_payments` ADD CONSTRAINT `bookshop_sale_payments_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `bookshop_sales`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


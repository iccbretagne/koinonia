-- CreateTable
CREATE TABLE `bookshop_origins` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `kind` ENUM('OWN', 'CONSIGNMENT') NOT NULL,
    `reversePct` DECIMAL(5, 2) NOT NULL,
    `priority` INTEGER NOT NULL DEFAULT 1,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bookshop_origins_churchId_name_key`(`churchId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_books` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(32) NULL,
    `title` VARCHAR(255) NOT NULL,
    `subtitle` VARCHAR(255) NULL,
    `author` VARCHAR(255) NULL,
    `publisher` VARCHAR(120) NULL,
    `category` VARCHAR(60) NULL,
    `description` TEXT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `minStock` INTEGER NOT NULL DEFAULT 2,
    `isPack` BOOLEAN NOT NULL DEFAULT false,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `coverKey` VARCHAR(512) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bookshop_books_churchId_active_idx`(`churchId`, `active`),
    UNIQUE INDEX `bookshop_books_churchId_code_key`(`churchId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_pack_items` (
    `packId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`packId`, `bookId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `originId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitCost` DECIMAL(10, 2) NULL,
    `reversePct` DECIMAL(5, 2) NOT NULL,
    `note` VARCHAR(500) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bookshop_receipts_churchId_date_idx`(`churchId`, `date`),
    INDEX `bookshop_receipts_bookId_originId_idx`(`bookId`, `originId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_adjustments` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `originId` VARCHAR(191) NOT NULL,
    `delta` INTEGER NOT NULL,
    `reason` ENUM('DAMAGE', 'LOSS', 'GIFT', 'INVENTORY', 'CORRECTION') NOT NULL,
    `note` VARCHAR(500) NULL,
    `status` ENUM('PENDING', 'APPLIED', 'REJECTED') NOT NULL,
    `declaredById` VARCHAR(191) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewNote` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bookshop_adjustments_churchId_status_idx`(`churchId`, `status`),
    INDEX `bookshop_adjustments_bookId_originId_idx`(`bookId`, `originId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_publisher_sites` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `publisher` VARCHAR(120) NOT NULL,
    `url` VARCHAR(255) NOT NULL,
    `engine` VARCHAR(20) NOT NULL DEFAULT 'shopify',
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `bookshop_publisher_sites_churchId_publisher_key`(`churchId`, `publisher`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookshop_origins` ADD CONSTRAINT `bookshop_origins_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_books` ADD CONSTRAINT `bookshop_books_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_pack_items` ADD CONSTRAINT `bookshop_pack_items_packId_fkey` FOREIGN KEY (`packId`) REFERENCES `bookshop_books`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_pack_items` ADD CONSTRAINT `bookshop_pack_items_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipts` ADD CONSTRAINT `bookshop_receipts_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipts` ADD CONSTRAINT `bookshop_receipts_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipts` ADD CONSTRAINT `bookshop_receipts_originId_fkey` FOREIGN KEY (`originId`) REFERENCES `bookshop_origins`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_receipts` ADD CONSTRAINT `bookshop_receipts_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_adjustments` ADD CONSTRAINT `bookshop_adjustments_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_adjustments` ADD CONSTRAINT `bookshop_adjustments_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_adjustments` ADD CONSTRAINT `bookshop_adjustments_originId_fkey` FOREIGN KEY (`originId`) REFERENCES `bookshop_origins`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_adjustments` ADD CONSTRAINT `bookshop_adjustments_declaredById_fkey` FOREIGN KEY (`declaredById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_adjustments` ADD CONSTRAINT `bookshop_adjustments_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_publisher_sites` ADD CONSTRAINT `bookshop_publisher_sites_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


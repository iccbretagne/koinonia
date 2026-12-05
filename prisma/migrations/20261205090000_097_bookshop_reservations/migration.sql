-- CreateTable
CREATE TABLE `bookshop_reservations` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `source` ENUM('COUNTER', 'ONLINE') NOT NULL,
    `status` ENUM('PENDING', 'READY', 'SERVED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `customerName` VARCHAR(120) NOT NULL,
    `email` VARCHAR(254) NULL,
    `phone` VARCHAR(40) NULL,
    `note` VARCHAR(1000) NULL,
    `consentAt` DATETIME(3) NULL,
    `readyAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `saleId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NULL,
    `anonymizedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bookshop_reservations_saleId_key`(`saleId`),
    INDEX `bookshop_reservations_churchId_status_createdAt_idx`(`churchId`, `status`, `createdAt`),
    INDEX `bookshop_reservations_closedAt_anonymizedAt_idx`(`closedAt`, `anonymizedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_reservation_lines` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `bookId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,

    INDEX `bookshop_reservation_lines_reservationId_idx`(`reservationId`),
    INDEX `bookshop_reservation_lines_bookId_idx`(`bookId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_settings` (
    `churchId` VARCHAR(191) NOT NULL,
    `storefrontEnabled` BOOLEAN NOT NULL DEFAULT false,
    `storefrontIntro` TEXT NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`churchId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookshop_reservations` ADD CONSTRAINT `bookshop_reservations_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_reservations` ADD CONSTRAINT `bookshop_reservations_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `bookshop_sales`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_reservations` ADD CONSTRAINT `bookshop_reservations_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_reservation_lines` ADD CONSTRAINT `bookshop_reservation_lines_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `bookshop_reservations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_reservation_lines` ADD CONSTRAINT `bookshop_reservation_lines_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `bookshop_books`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_settings` ADD CONSTRAINT `bookshop_settings_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


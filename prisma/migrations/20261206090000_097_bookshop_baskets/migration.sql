-- CreateTable
CREATE TABLE `bookshop_baskets` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `lines` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `takenAt` DATETIME(3) NULL,
    `takenById` VARCHAR(191) NULL,

    INDEX `bookshop_baskets_churchId_takenAt_createdAt_idx`(`churchId`, `takenAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookshop_baskets` ADD CONSTRAINT `bookshop_baskets_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_baskets` ADD CONSTRAINT `bookshop_baskets_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookshop_baskets` ADD CONSTRAINT `bookshop_baskets_takenById_fkey` FOREIGN KEY (`takenById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


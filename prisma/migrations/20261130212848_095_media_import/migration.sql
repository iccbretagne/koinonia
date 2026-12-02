-- AlterTable
ALTER TABLE `media_photos` ADD COLUMN `contentHash` CHAR(64) NULL;

-- CreateTable
CREATE TABLE `media_import_tickets` (
    `id` VARCHAR(191) NOT NULL,
    `hash` CHAR(64) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `mediaEventId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `mcpGrantId` VARCHAR(191) NULL,
    `maxFiles` INTEGER NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `revokedById` VARCHAR(191) NULL,
    `lastUsedAt` DATETIME(3) NULL,
    `summarizedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `media_import_tickets_hash_key`(`hash`),
    INDEX `media_import_tickets_mediaEventId_idx`(`mediaEventId`),
    INDEX `media_import_tickets_churchId_expiresAt_idx`(`churchId`, `expiresAt`),
    INDEX `media_import_tickets_createdById_idx`(`createdById`),
    INDEX `media_import_tickets_revokedById_idx`(`revokedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `media_import_items` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `contentHash` CHAR(64) NOT NULL,
    `filename` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `ext` VARCHAR(10) NOT NULL,
    `status` ENUM('RECEIVED', 'PROCESSED', 'DUPLICATE', 'REJECTED') NOT NULL DEFAULT 'RECEIVED',
    `reason` VARCHAR(255) NULL,
    `photoId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `media_import_items_status_createdAt_idx`(`status`, `createdAt`),
    UNIQUE INDEX `media_import_items_ticketId_contentHash_key`(`ticketId`, `contentHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `media_photos_mediaEventId_contentHash_idx` ON `media_photos`(`mediaEventId`, `contentHash`);

-- AddForeignKey
ALTER TABLE `media_import_tickets` ADD CONSTRAINT `media_import_tickets_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `media_import_tickets` ADD CONSTRAINT `media_import_tickets_mediaEventId_fkey` FOREIGN KEY (`mediaEventId`) REFERENCES `media_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `media_import_tickets` ADD CONSTRAINT `media_import_tickets_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `media_import_tickets` ADD CONSTRAINT `media_import_tickets_revokedById_fkey` FOREIGN KEY (`revokedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `media_import_items` ADD CONSTRAINT `media_import_items_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `media_import_tickets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

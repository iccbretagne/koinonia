-- CreateTable
CREATE TABLE `church_portals` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(63) NOT NULL,
    `draft` JSON NOT NULL,
    `published` JSON NULL,
    `publishedAt` DATETIME(3) NULL,
    `publishedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `church_portals_churchId_key`(`churchId`),
    UNIQUE INDEX `church_portals_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `church_portal_assets` (
    `id` VARCHAR(191) NOT NULL,
    `portalId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(255) NOT NULL,
    `width` INTEGER NOT NULL,
    `height` INTEGER NOT NULL,
    `bytes` INTEGER NOT NULL,
    `name` VARCHAR(120) NOT NULL DEFAULT '',
    `alt` VARCHAR(200) NOT NULL DEFAULT '',
    `variants` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `church_portal_assets_portalId_idx`(`portalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `church_portals` ADD CONSTRAINT `church_portals_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `church_portal_assets` ADD CONSTRAINT `church_portal_assets_portalId_fkey` FOREIGN KEY (`portalId`) REFERENCES `church_portals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

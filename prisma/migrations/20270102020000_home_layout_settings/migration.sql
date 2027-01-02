-- CreateTable
CREATE TABLE `home_layout_settings` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `role` ENUM('SUPER_ADMIN', 'ADMIN', 'SECRETARY', 'MINISTER', 'DEPARTMENT_HEAD', 'DISCIPLE_MAKER', 'REPORTER', 'STAR', 'PASTORAL_CARE_REFERENT', 'ACCOUNTANT') NULL,
    `layout` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `home_layout_settings_churchId_userId_key`(`churchId`, `userId`),
    UNIQUE INDEX `home_layout_settings_churchId_role_key`(`churchId`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `home_layout_settings` ADD CONSTRAINT `home_layout_settings_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `home_layout_settings` ADD CONSTRAINT `home_layout_settings_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


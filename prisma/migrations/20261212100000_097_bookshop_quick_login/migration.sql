-- Librairie, lot 8f (spec 097, ADR-0037) : connexion rapide à la caisse par QR code.
-- CreateTable
CREATE TABLE `bookshop_quick_logins` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `deviceSecretHash` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `bookshop_quick_logins_tokenHash_key`(`tokenHash`),
    INDEX `bookshop_quick_logins_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Librairie, lot 8f (spec 097, ADR-0037) : connexion rapide à la caisse par QR code et postes de
-- caisse enregistrés (lien de démarrage sans session).
-- CreateTable
CREATE TABLE `bookshop_quick_logins` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `deviceSecretHash` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `tillId` VARCHAR(191) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `bookshop_quick_logins_tokenHash_key`(`tokenHash`),
    INDEX `bookshop_quick_logins_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookshop_tills` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `keyHash` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastUsedAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,
    `revokedById` VARCHAR(191) NULL,

    UNIQUE INDEX `bookshop_tills_keyHash_key`(`keyHash`),
    INDEX `bookshop_tills_churchId_revokedAt_idx`(`churchId`, `revokedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `finance_delegations` (
    `id` VARCHAR(191) NOT NULL,
    `ownerChurchId` VARCHAR(191) NOT NULL,
    `delegateChurchId` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'ACTIVE', 'REVOKED') NOT NULL DEFAULT 'PENDING',
    `liveKey` VARCHAR(191) NULL,
    `capabilities` JSON NOT NULL,
    `codeHash` CHAR(64) NULL,
    `codeExpiresAt` DATETIME(3) NULL,
    `allAccountants` BOOLEAN NOT NULL DEFAULT false,
    `createdById` VARCHAR(191) NULL,
    `acceptedById` VARCHAR(191) NULL,
    `activatedAt` DATETIME(3) NULL,
    `revokedById` VARCHAR(191) NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `finance_delegations_liveKey_key`(`liveKey`),
    UNIQUE INDEX `finance_delegations_codeHash_key`(`codeHash`),
    INDEX `finance_delegations_ownerChurchId_status_idx`(`ownerChurchId`, `status`),
    INDEX `finance_delegations_delegateChurchId_status_idx`(`delegateChurchId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `finance_delegation_members` (
    `id` VARCHAR(191) NOT NULL,
    `delegationId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `addedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `finance_delegation_members_userId_idx`(`userId`),
    UNIQUE INDEX `finance_delegation_members_delegationId_userId_key`(`delegationId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `finance_delegations` ADD CONSTRAINT `finance_delegations_ownerChurchId_fkey` FOREIGN KEY (`ownerChurchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `finance_delegations` ADD CONSTRAINT `finance_delegations_delegateChurchId_fkey` FOREIGN KEY (`delegateChurchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `finance_delegation_members` ADD CONSTRAINT `finance_delegation_members_delegationId_fkey` FOREIGN KEY (`delegationId`) REFERENCES `finance_delegations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `finance_delegation_members` ADD CONSTRAINT `finance_delegation_members_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


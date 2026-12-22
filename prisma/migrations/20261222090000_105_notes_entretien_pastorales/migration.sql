-- Spec 105 / ADR-0039 : carnet d'entretiens pastoraux, contenu chiffré côté serveur (non destructif).
-- CreateTable
CREATE TABLE `pastoral_notebook_contacts` (
    `id` VARCHAR(36) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `nameEnc` TEXT NOT NULL,
    `appointmentRequestId` VARCHAR(191) NULL,
    `msdpFollowUpId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `pastoral_notebook_contacts_churchId_authorId_idx`(`churchId`, `authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pastoral_notes` (
    `id` VARCHAR(36) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(36) NOT NULL,
    `heldOn` DATE NOT NULL,
    `kind` ENUM('RENDEZ_VOUS', 'APPEL', 'VISITE', 'AUTRE') NOT NULL DEFAULT 'RENDEZ_VOUS',
    `bodyEnc` TEXT NOT NULL,
    `prayerEnc` TEXT NULL,
    `transmittedById` VARCHAR(191) NULL,
    `transmittedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `pastoral_notes_contactId_heldOn_idx`(`contactId`, `heldOn`),
    INDEX `pastoral_notes_churchId_authorId_idx`(`churchId`, `authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `pastoral_notebook_contacts` ADD CONSTRAINT `pastoral_notebook_contacts_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pastoral_notebook_contacts` ADD CONSTRAINT `pastoral_notebook_contacts_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pastoral_notes` ADD CONSTRAINT `pastoral_notes_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pastoral_notes` ADD CONSTRAINT `pastoral_notes_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pastoral_notes` ADD CONSTRAINT `pastoral_notes_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `pastoral_notebook_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pastoral_notes` ADD CONSTRAINT `pastoral_notes_transmittedById_fkey` FOREIGN KEY (`transmittedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


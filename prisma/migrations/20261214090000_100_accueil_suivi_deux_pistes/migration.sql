-- Spec 100 : accueil et suivi des nouveaux arrivants et des nouveaux convertis (deux pistes).

-- Dossier d'accueil : piste Intégration ouverte ou non, première venue, souhait « Autre chose »,
-- étape « familles comprises ».
ALTER TABLE `family_integration_requests` ADD COLUMN `familiesExplainedAt` DATETIME(3) NULL,
    ADD COLUMN `firstVisit` BOOLEAN NULL,
    ADD COLUMN `integrationTrack` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `intentionOther` VARCHAR(300) NULL,
    MODIFY `intention` ENUM('DISCOVER', 'ACCOMPANY', 'JOIN_FAMILY', 'OTHER') NULL;

-- Suivi MSDP : étapes et formations ouvertes au berger par le référent.
ALTER TABLE `msdp_follow_ups` ADD COLUMN `sharedWithBergerAt` DATETIME(3) NULL,
    ADD COLUMN `sharedWithBergerById` VARCHAR(191) NULL;

-- Parcours : formations datées et assiduité ; l'ancienne case « PCNC » (jamais renseignée en
-- production) disparaît.
DROP INDEX `person_journeys_churchId_followsPcnc_idx` ON `person_journeys`;
ALTER TABLE `person_journeys` DROP COLUMN `followsPcnc`,
    DROP COLUMN `pcncStartedAt`,
    ADD COLUMN `assiduous` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `assiduousAt` DATETIME(3) NULL,
    ADD COLUMN `pcnc001At` DATETIME(3) NULL,
    ADD COLUMN `pcnc101At` DATETIME(3) NULL,
    ADD COLUMN `pcnc201At` DATETIME(3) NULL,
    ADD COLUMN `rttAt` DATETIME(3) NULL;

-- Formulaire public enregistré à chaque étape (« non envoyé »).
CREATE TABLE `integration_form_drafts` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `secretHash` CHAR(64) NOT NULL,
    `step` INTEGER NOT NULL DEFAULT 1,
    `answers` JSON NULL,
    `eventId` VARCHAR(191) NULL,
    `submittedAt` DATETIME(3) NULL,
    `anonymizedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `integration_form_drafts_churchId_createdAt_idx`(`churchId`, `createdAt`),
    INDEX `integration_form_drafts_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `integration_form_drafts` ADD CONSTRAINT `integration_form_drafts_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

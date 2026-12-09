-- Spec 102 : jalons du suivi des arrivants paramétrables par église (simples ou à étapes).

-- CreateTable
CREATE TABLE `journey_milestones` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `editors` JSON NOT NULL,
    `minSteps` INTEGER NULL,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `journey_milestones_churchId_position_idx`(`churchId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journey_milestone_steps` (
    `id` VARCHAR(191) NOT NULL,
    `milestoneId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `journey_milestone_steps_milestoneId_position_idx`(`milestoneId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journey_progress` (
    `id` VARCHAR(191) NOT NULL,
    `journeyId` VARCHAR(191) NOT NULL,
    `milestoneId` VARCHAR(191) NOT NULL,
    `stepId` VARCHAR(191) NULL,
    `key` VARCHAR(191) NOT NULL,
    `reachedAt` DATETIME(3) NOT NULL,
    `byId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `journey_progress_milestoneId_idx`(`milestoneId`),
    UNIQUE INDEX `journey_progress_journeyId_key_key`(`journeyId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `journey_milestones` ADD CONSTRAINT `journey_milestones_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journey_milestone_steps` ADD CONSTRAINT `journey_milestone_steps_milestoneId_fkey` FOREIGN KEY (`milestoneId`) REFERENCES `journey_milestones`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journey_progress` ADD CONSTRAINT `journey_progress_journeyId_fkey` FOREIGN KEY (`journeyId`) REFERENCES `person_journeys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journey_progress` ADD CONSTRAINT `journey_progress_milestoneId_fkey` FOREIGN KEY (`milestoneId`) REFERENCES `journey_milestones`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journey_progress` ADD CONSTRAINT `journey_progress_stepId_fkey` FOREIGN KEY (`stepId`) REFERENCES `journey_milestone_steps`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- ── Reprise : jeu par défaut pour chaque église, identifiants déterministes ─────────────────
-- Famille, Formation (PCNC 001, 101, 201, RTT), Assiduité, Service, Discipolat.
INSERT INTO `journey_milestones` (`id`, `churchId`, `label`, `description`, `position`, `editors`, `minSteps`, `updatedAt`)
SELECT CONCAT('jm', LEFT(MD5(CONCAT(c.`id`, ':famille')), 23)), c.`id`, 'Famille', 'Intégré dans une famille d''impact', 0, JSON_ARRAY('INTEGRATION'), NULL, CURRENT_TIMESTAMP(3) FROM `churches` c
UNION ALL
SELECT CONCAT('jm', LEFT(MD5(CONCAT(c.`id`, ':formation')), 23)), c.`id`, 'Formation', NULL, 1, JSON_ARRAY('FORMATION', 'MSDP', 'REFERENT'), NULL, CURRENT_TIMESTAMP(3) FROM `churches` c
UNION ALL
SELECT CONCAT('jm', LEFT(MD5(CONCAT(c.`id`, ':assiduite')), 23)), c.`id`, 'Assiduité', 'Vient régulièrement, on le voit au culte ou aux activités de l''église', 2, JSON_ARRAY('FORMATION', 'MSDP', 'REFERENT'), NULL, CURRENT_TIMESTAMP(3) FROM `churches` c
UNION ALL
SELECT CONCAT('jm', LEFT(MD5(CONCAT(c.`id`, ':service')), 23)), c.`id`, 'Service', 'Serviteur actif (STAR)', 3, JSON_ARRAY('INTEGRATION'), NULL, CURRENT_TIMESTAMP(3) FROM `churches` c
UNION ALL
SELECT CONCAT('jm', LEFT(MD5(CONCAT(c.`id`, ':discipolat')), 23)), c.`id`, 'Discipolat', 'Suivi de discipolat', 4, JSON_ARRAY('INTEGRATION'), NULL, CURRENT_TIMESTAMP(3) FROM `churches` c;

INSERT INTO `journey_milestone_steps` (`id`, `milestoneId`, `label`, `description`, `position`, `updatedAt`)
SELECT CONCAT('js', LEFT(MD5(CONCAT(c.`id`, ':', s.k)), 23)), CONCAT('jm', LEFT(MD5(CONCAT(c.`id`, ':formation')), 23)), s.label, s.descr, s.pos, CURRENT_TIMESTAMP(3)
FROM `churches` c
CROSS JOIN (
  SELECT 'pcnc001' AS k, 'PCNC 001' AS label, 'Bienvenue dans le royaume' AS descr, 0 AS pos
  UNION ALL SELECT 'pcnc101', 'PCNC 101', NULL, 1
  UNION ALL SELECT 'pcnc201', 'PCNC 201', NULL, 2
  UNION ALL SELECT 'rtt', 'RTT', NULL, 3
) s;

-- ── Reprise de l'avancement déjà saisi (colonnes conservées une release) ─────────────────────
INSERT INTO `journey_progress` (`id`, `journeyId`, `milestoneId`, `stepId`, `key`, `reachedAt`)
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':famille')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':famille')), 23)), NULL, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':famille')), 23)), COALESCE(j.`familyIntegratedAt`, j.`updatedAt`) FROM `person_journeys` j WHERE j.`integratedInFamily` = 1
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':pcnc001')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':formation')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':pcnc001')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':pcnc001')), 23)), j.`pcnc001At` FROM `person_journeys` j WHERE j.`pcnc001At` IS NOT NULL
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':pcnc101')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':formation')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':pcnc101')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':pcnc101')), 23)), j.`pcnc101At` FROM `person_journeys` j WHERE j.`pcnc101At` IS NOT NULL
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':pcnc201')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':formation')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':pcnc201')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':pcnc201')), 23)), j.`pcnc201At` FROM `person_journeys` j WHERE j.`pcnc201At` IS NOT NULL
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':rtt')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':formation')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':rtt')), 23)), CONCAT('js', LEFT(MD5(CONCAT(j.`churchId`, ':rtt')), 23)), j.`rttAt` FROM `person_journeys` j WHERE j.`rttAt` IS NOT NULL
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':assiduite')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':assiduite')), 23)), NULL, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':assiduite')), 23)), COALESCE(j.`assiduousAt`, j.`updatedAt`) FROM `person_journeys` j WHERE j.`assiduous` = 1
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':service')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':service')), 23)), NULL, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':service')), 23)), COALESCE(j.`starSince`, j.`updatedAt`) FROM `person_journeys` j WHERE j.`isStar` = 1
UNION ALL
SELECT CONCAT('jp', LEFT(MD5(CONCAT(j.`id`, ':discipolat')), 23)), j.`id`, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':discipolat')), 23)), NULL, CONCAT('jm', LEFT(MD5(CONCAT(j.`churchId`, ':discipolat')), 23)), COALESCE(j.`discipleshipSince`, j.`updatedAt`) FROM `person_journeys` j WHERE j.`inDiscipleship` = 1;

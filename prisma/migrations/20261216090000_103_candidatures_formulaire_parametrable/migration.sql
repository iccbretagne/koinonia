-- Spec 103 : formulaire de candidature paramétrable par église, versionné par instantané.

-- CreateTable
CREATE TABLE `serving_form_versions` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `definition` JSON NOT NULL,
    `publishedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `publishedById` VARCHAR(191) NULL,
    `supersededAt` DATETIME(3) NULL,

    UNIQUE INDEX `serving_form_versions_churchId_number_key`(`churchId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `serving_forms` (
    `id` VARCHAR(191) NOT NULL,
    `churchId` VARCHAR(191) NOT NULL,
    `draft` JSON NULL,
    `draftRevision` INTEGER NOT NULL DEFAULT 0,
    `draftUpdatedAt` DATETIME(3) NULL,
    `draftUpdatedById` VARCHAR(191) NULL,
    `publishedVersionId` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `serving_forms_churchId_key`(`churchId`),
    UNIQUE INDEX `serving_forms_publishedVersionId_key`(`publishedVersionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable : réponses (nullables le temps de la reprise), version remplie, ancienne fiche
ALTER TABLE `serving_applications` ADD COLUMN `answers` JSON NULL,
    ADD COLUMN `formVersionId` VARCHAR(191) NULL,
    MODIFY `pcncTrainings` JSON NULL;

-- Reprise des candidatures existantes vers le formulaire par défaut (version 0, formVersionId
-- NULL). Les clés sont celles de DEFAULT_SERVING_FORM (src/modules/serving/services/default-form.ts,
-- vérifié par default-form.test.ts). Une valeur absente est omise (CONCAT_WS ignore les NULL),
-- comme le moteur de formulaires omet une réponse non renseignée.
UPDATE `serving_applications` SET `answers` = CONCAT('{', CONCAT_WS(',',
    CONCAT('"firstName":', JSON_QUOTE(`firstName`)),
    CONCAT('"lastName":', JSON_QUOTE(`lastName`)),
    CONCAT('"birthDate":', JSON_QUOTE(DATE_FORMAT(`birthDate`, '%Y-%m-%d'))),
    IF(`profession` IS NULL OR `profession` = '', NULL, CONCAT('"profession":', JSON_QUOTE(`profession`))),
    IF(`maritalStatus` IS NULL, NULL, CONCAT('"maritalStatus":', JSON_QUOTE(`maritalStatus`))),
    IF(`childrenCount` IS NULL, NULL, CONCAT('"childrenCount":', `childrenCount`)),
    IF(COALESCE(`street`, '') = '' AND COALESCE(`postalCode`, '') = '' AND COALESCE(`city`, '') = '' AND COALESCE(`country`, '') = '',
       NULL,
       CONCAT('"address":{', CONCAT_WS(',',
           IF(COALESCE(`street`, '') = '', NULL, CONCAT('"street":', JSON_QUOTE(`street`))),
           IF(COALESCE(`postalCode`, '') = '', NULL, CONCAT('"postalCode":', JSON_QUOTE(`postalCode`))),
           IF(COALESCE(`city`, '') = '', NULL, CONCAT('"city":', JSON_QUOTE(`city`))),
           IF(COALESCE(`country`, '') = '', NULL, CONCAT('"country":', JSON_QUOTE(`country`)))
       ), '}')),
    IF(`phone` IS NULL OR `phone` = '', NULL, CONCAT('"phone":', JSON_QUOTE(`phone`))),
    IF(`email` IS NULL OR `email` = '', NULL, CONCAT('"email":', JSON_QUOTE(`email`))),
    IF(`baptized` IS NULL, NULL, CONCAT('"baptized":', IF(`baptized`, 'true', 'false'))),
    IF(`baptismDate` IS NULL, NULL, CONCAT('"baptismDate":', JSON_QUOTE(DATE_FORMAT(`baptismDate`, '%Y-%m-%d')))),
    IF(`baptismPlace` IS NULL OR `baptismPlace` = '', NULL, CONCAT('"baptismPlace":', JSON_QUOTE(`baptismPlace`))),
    IF(`previousChurch` IS NULL, NULL, CONCAT('"previousChurch":', IF(`previousChurch`, 'true', 'false'))),
    IF(`previousChurchName` IS NULL OR `previousChurchName` = '', NULL, CONCAT('"previousChurchName":', JSON_QUOTE(`previousChurchName`))),
    IF(`previousChurchLocation` IS NULL OR `previousChurchLocation` = '', NULL, CONCAT('"previousChurchLocation":', JSON_QUOTE(`previousChurchLocation`))),
    IF(`pcncTrainings` IS NULL OR JSON_LENGTH(`pcncTrainings`) = 0, NULL, CONCAT('"pcncTrainings":', `pcncTrainings`)),
    IF(`hasServed` IS NULL, NULL, CONCAT('"hasServed":', IF(`hasServed`, 'true', 'false'))),
    IF(`servedDepartment` IS NULL OR `servedDepartment` = '', NULL, CONCAT('"servedDepartment":', JSON_QUOTE(`servedDepartment`))),
    IF(`ministryService` IS NULL OR `ministryService` = '', NULL, CONCAT('"ministryService":', JSON_QUOTE(`ministryService`))),
    IF(`communityService` IS NULL OR `communityService` = '', NULL, CONCAT('"communityService":', JSON_QUOTE(`communityService`))),
    IF(`otherRoles` IS NULL OR `otherRoles` = '', NULL, CONCAT('"otherRoles":', JSON_QUOTE(`otherRoles`))),
    IF(`availableToServe` IS NULL, NULL, CONCAT('"availableToServe":', IF(`availableToServe`, 'true', 'false'))),
    IF(`interests` IS NULL OR `interests` = '', NULL, CONCAT('"interests":', JSON_QUOTE(`interests`))),
    IF(`observations` IS NULL OR `observations` = '', NULL, CONCAT('"observations":', JSON_QUOTE(`observations`))),
    IF(`journeyDetails` IS NULL OR `journeyDetails` = '', NULL, CONCAT('"journeyDetails":', JSON_QUOTE(`journeyDetails`))),
    IF(`spiritualGoals` IS NULL OR `spiritualGoals` = '', NULL, CONCAT('"spiritualGoals":', JSON_QUOTE(`spiritualGoals`))),
    IF(`specificDetails` IS NULL OR `specificDetails` = '', NULL, CONCAT('"specificDetails":', JSON_QUOTE(`specificDetails`)))
), '}');

-- Réponses obligatoires une fois reprises
ALTER TABLE `serving_applications` MODIFY `answers` JSON NOT NULL;

-- CreateIndex
CREATE INDEX `serving_applications_formVersionId_idx` ON `serving_applications`(`formVersionId`);

-- AddForeignKey
ALTER TABLE `serving_applications` ADD CONSTRAINT `serving_applications_formVersionId_fkey` FOREIGN KEY (`formVersionId`) REFERENCES `serving_form_versions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `serving_forms` ADD CONSTRAINT `serving_forms_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `serving_forms` ADD CONSTRAINT `serving_forms_publishedVersionId_fkey` FOREIGN KEY (`publishedVersionId`) REFERENCES `serving_form_versions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `serving_form_versions` ADD CONSTRAINT `serving_form_versions_churchId_fkey` FOREIGN KEY (`churchId`) REFERENCES `churches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

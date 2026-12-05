-- Librairie, lot 8e (spec 097) : série et tome d'un livre.
ALTER TABLE `bookshop_books` ADD COLUMN `series` VARCHAR(120) NULL,
    ADD COLUMN `volume` VARCHAR(20) NULL;

-- Livres repris d'eLib (églises passées par la reprise seulement) : la reprise avait ajouté le
-- tome à la fin du titre (« Titre — Tome 2 », « Titre — AT+NT ») et rangé la série dans le
-- sous-titre (« Série : X », ou « Sous-titre · Série : X »). On les remet dans leurs champs, une
-- colonne par instruction (l'ordre des affectations d'un même UPDATE n'est pas garanti).

-- 1. Tome : dernier segment après « — » (« Tome N » ⇒ « N »).
UPDATE `bookshop_books`
SET `volume` = LEFT(
      CASE WHEN SUBSTRING_INDEX(`title`, ' — ', -1) REGEXP '^Tome [0-9]+$'
           THEN SUBSTRING(SUBSTRING_INDEX(`title`, ' — ', -1), 6)
           ELSE SUBSTRING_INDEX(`title`, ' — ', -1) END, 20)
WHERE `title` LIKE '% — %'
  AND `churchId` IN (SELECT `churchId` FROM `bookshop_settings` WHERE `importStatus` IS NOT NULL);

-- 2. Titre : sans ce dernier segment.
UPDATE `bookshop_books`
SET `title` = LEFT(`title`, CHAR_LENGTH(`title`) - CHAR_LENGTH(SUBSTRING_INDEX(`title`, ' — ', -1)) - 3)
WHERE `volume` IS NOT NULL AND `title` LIKE '% — %'
  AND `churchId` IN (SELECT `churchId` FROM `bookshop_settings` WHERE `importStatus` IS NOT NULL);

-- 3. Série : ce qui suit « Série : ».
UPDATE `bookshop_books`
SET `series` = LEFT(SUBSTRING_INDEX(`subtitle`, 'Série : ', -1), 120)
WHERE (`subtitle` LIKE 'Série : %' OR `subtitle` LIKE '% · Série : %')
  AND `churchId` IN (SELECT `churchId` FROM `bookshop_settings` WHERE `importStatus` IS NOT NULL);

-- 4. Sous-titre : sans la série.
UPDATE `bookshop_books`
SET `subtitle` = CASE WHEN `subtitle` LIKE 'Série : %' THEN NULL
                      ELSE SUBSTRING_INDEX(`subtitle`, ' · Série : ', 1) END
WHERE `series` IS NOT NULL AND (`subtitle` LIKE 'Série : %' OR `subtitle` LIKE '% · Série : %')
  AND `churchId` IN (SELECT `churchId` FROM `bookshop_settings` WHERE `importStatus` IS NOT NULL);

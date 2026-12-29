-- ADR-0037 (amendement) : portée d'une session. NULL = session ordinaire ; 'TILL' = session de
-- caisse, limitée à la librairie et jamais prolongée.
-- AlterTable
ALTER TABLE `sessions` ADD COLUMN `scope` VARCHAR(191) NULL;

-- Les sessions de caisse déjà ouvertes ne se distinguent pas des autres : les comptes qui ont
-- utilisé la connexion rapide se reconnectent une fois.
DELETE `s` FROM `sessions` `s`
INNER JOIN `audit_logs` `a` ON `a`.`userId` = `s`.`userId`
WHERE `a`.`entityType` = 'BookshopQuickLogin' AND `a`.`action` = 'CREATE';

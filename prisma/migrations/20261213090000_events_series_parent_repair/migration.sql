-- Issue #849 : séries d'événements dont le parent a été supprimé seul ou retiré de la série. Leurs
-- occurrences gardaient un `seriesId` vers un événement absent (ou devenu indépendant) : « Série »
-- menait à une page introuvable. On applique la règle désormais tenue par le code
-- (`promoteSeriesSuccessors`) : la première occurrence restante (par date) devient le parent,
-- reprend la règle de récurrence et les autres s'y rattachent ; seule, elle devient indépendante.
-- Ne touche aucune série saine (parent présent et marqué parent).

CREATE TEMPORARY TABLE `series_repair` AS
SELECT
  o.`seriesId` AS `oldId`,
  (SELECT e2.`id` FROM `events` e2 WHERE e2.`seriesId` = o.`seriesId` ORDER BY e2.`date`, e2.`id` LIMIT 1) AS `newId`,
  COUNT(*) AS `n`
FROM `events` o
WHERE o.`seriesId` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `events` p WHERE p.`id` = o.`seriesId` AND p.`isRecurrenceParent` = 1)
GROUP BY o.`seriesId`;

-- 1. Les autres occurrences se rattachent au nouveau parent.
UPDATE `events` e
JOIN `series_repair` r ON e.`seriesId` = r.`oldId` AND e.`id` <> r.`newId`
SET e.`seriesId` = r.`newId`;

-- 2. Le nouveau parent (ou l'occurrence restée seule, rendue indépendante).
UPDATE `events` e
JOIN `series_repair` r ON e.`id` = r.`newId`
SET e.`isRecurrenceParent` = (r.`n` > 1),
    e.`recurrenceRule` = IF(r.`n` > 1, e.`recurrenceRule`, NULL),
    e.`seriesId` = NULL;

DROP TEMPORARY TABLE `series_repair`;

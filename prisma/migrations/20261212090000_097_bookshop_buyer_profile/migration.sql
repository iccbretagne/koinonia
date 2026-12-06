-- Librairie, lot 8f (spec 097) : tranches d'âge bornées, communes à Koinonia — moins de 18 ans,
-- 18–35 ans (YOUNG_ADULT), 35–65 ans (ADULT), plus de 65 ans (OVER_65). Les tranches chiffrées
-- des premiers lots, plus proposées depuis le lot 8b, sont reclassées sans perte : chacune tient
-- entière dans une tranche. « Couple » reste dans l'enum du genre pour l'historique.
UPDATE `bookshop_sales` SET `buyerAge` = 'YOUNG_ADULT' WHERE `buyerAge` IN ('AGE_18_25', 'AGE_26_35');
UPDATE `bookshop_sales` SET `buyerAge` = 'ADULT' WHERE `buyerAge` IN ('AGE_36_50', 'AGE_51_65');

ALTER TABLE `bookshop_sales`
    MODIFY `buyerAge` ENUM('UNDER_18', 'YOUNG_ADULT', 'ADULT', 'OVER_65') NULL;

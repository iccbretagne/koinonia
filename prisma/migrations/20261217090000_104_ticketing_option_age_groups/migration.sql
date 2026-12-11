-- Spec 104 : options de billetterie réservées à certaines tranches d'âge (non destructif).
ALTER TABLE `ticketing_options`
    ADD COLUMN `ageGroups` JSON NULL;

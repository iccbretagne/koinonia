-- Spec 098 : choix obligatoires et conditionnels des options de billetterie (non destructif).
ALTER TABLE `ticketing_options`
    ADD COLUMN `required` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `dependsOn` JSON NULL;

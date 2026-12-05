-- Librairie (spec 097) : profil de l'acheteur noté au téléphone avec le panier, sans nom,
-- repris à l'encaissement pour les statistiques de vente.
ALTER TABLE `bookshop_baskets` ADD COLUMN `buyerGender` ENUM('FEMALE', 'MALE', 'COUPLE') NULL,
    ADD COLUMN `buyerAge` ENUM('UNDER_18', 'AGE_18_25', 'AGE_26_35', 'AGE_36_50', 'AGE_51_65', 'OVER_65', 'YOUNG_ADULT', 'ADULT') NULL,
    ADD COLUMN `buyerStar` BOOLEAN NULL;

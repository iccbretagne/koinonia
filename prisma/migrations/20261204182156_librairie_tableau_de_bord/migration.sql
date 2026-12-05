-- Spec 097, lot 8b : genre « Couple » et moment de service sur la vente, comme dans eLib.
-- AlterTable
ALTER TABLE `bookshop_sales` ADD COLUMN `moment` VARCHAR(60) NULL,
    MODIFY `buyerGender` ENUM('FEMALE', 'MALE', 'COUPLE') NULL;

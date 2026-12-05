-- Spec 097 : un code-barres peut être partagé par plusieurs livres (erreur ou choix d'éditeur,
-- comme dans eLib). L'index simple est créé AVANT de retirer l'index unique, pour que la clé
-- étrangère vers l'église garde toujours un index (MariaDB le refuse sinon).

-- CreateIndex
CREATE INDEX `bookshop_books_churchId_code_idx` ON `bookshop_books`(`churchId`, `code`);

-- DropIndex
DROP INDEX `bookshop_books_churchId_code_key` ON `bookshop_books`;

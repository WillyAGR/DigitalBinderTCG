-- El login pasa de correo a usuario. (La tabla User estaba vacía al aplicar esta migración.)
DROP INDEX "User_email_key";
ALTER TABLE "User" DROP COLUMN "email",
ADD COLUMN     "username" TEXT NOT NULL;
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

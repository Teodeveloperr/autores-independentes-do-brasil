-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "colaborador" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "colaboradorEmail" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'publicado';

-- CreateTable
CREATE TABLE "ConviteArtigo" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "nome" TEXT,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usosMax" INTEGER NOT NULL DEFAULT 1,
    "usos" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConviteArtigo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConviteArtigo_token_key" ON "ConviteArtigo"("token");

-- CreateIndex
CREATE INDEX "Article_status_createdAt_idx" ON "Article"("status", "createdAt");

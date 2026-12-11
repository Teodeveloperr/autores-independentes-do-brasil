-- CreateTable
CREATE TABLE "AvisoAdmin" (
    "id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "detalhe" TEXT NOT NULL,
    "chave" TEXT,
    "lidoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvisoAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AvisoAdmin_chave_key" ON "AvisoAdmin"("chave");

-- CreateIndex
CREATE INDEX "AvisoAdmin_createdAt_idx" ON "AvisoAdmin"("createdAt");


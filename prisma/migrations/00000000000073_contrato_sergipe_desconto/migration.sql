-- AlterTable
ALTER TABLE "ContratoSergipe" ADD COLUMN "valorTabelaCentavos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "descontoPercentual" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "planoAssinante" TEXT;

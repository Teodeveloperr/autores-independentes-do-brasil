-- CreateTable
CREATE TABLE "InscricaoPremioNacional" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "nomeArtistico" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "genero" TEXT NOT NULL,
    "sinopse" TEXT NOT NULL,
    "biografia" TEXT NOT NULL,
    "coautoria" BOOLEAN NOT NULL DEFAULT false,
    "coautores" TEXT,
    "pasta" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "manuscritoNome" TEXT NOT NULL,
    "manuscritoBytes" INTEGER NOT NULL,
    "manuscritoSha256" TEXT,
    "caracteres" INTEGER,
    "conferirManual" BOOLEAN NOT NULL DEFAULT false,
    "conferirMotivo" TEXT,
    "aceites" JSONB NOT NULL,
    "formaPagamento" TEXT NOT NULL,
    "pagamentoStatus" TEXT NOT NULL DEFAULT 'aguardando',
    "token" TEXT,
    "asaasPaymentId" TEXT,
    "asaasInvoiceUrl" TEXT,
    "valorCentavos" INTEGER,
    "valorLiquidoCentavos" INTEGER,
    "pagoEm" TIMESTAMP(3),
    "disponivelEm" TIMESTAMP(3),
    "emailPagoEnviadoEm" TIMESTAMP(3),
    "repasseStatus" TEXT,
    "repasseValorCentavos" INTEGER,
    "repasseAsaasTransferId" TEXT,
    "repasseEm" TIMESTAMP(3),
    "repasseErro" TEXT,

    CONSTRAINT "InscricaoPremioNacional_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InscricaoPremioNacional_pasta_key" ON "InscricaoPremioNacional"("pasta");

-- CreateIndex
CREATE UNIQUE INDEX "InscricaoPremioNacional_token_key" ON "InscricaoPremioNacional"("token");

-- CreateIndex
CREATE UNIQUE INDEX "InscricaoPremioNacional_asaasPaymentId_key" ON "InscricaoPremioNacional"("asaasPaymentId");

-- CreateIndex
CREATE INDEX "InscricaoPremioNacional_createdAt_idx" ON "InscricaoPremioNacional"("createdAt");

-- CreateIndex
CREATE INDEX "InscricaoPremioNacional_pagamentoStatus_idx" ON "InscricaoPremioNacional"("pagamentoStatus");


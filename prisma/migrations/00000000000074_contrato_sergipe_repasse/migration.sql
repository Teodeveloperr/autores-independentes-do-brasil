-- CreateTable
CREATE TABLE "ContratoSergipePagamento" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "asaasPaymentId" TEXT NOT NULL,
    "formaPagamento" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "valorLiquidoCentavos" INTEGER,
    "disponivelEm" TIMESTAMP(3),
    "repasseValorCentavos" INTEGER NOT NULL,
    "repasseStatus" TEXT NOT NULL DEFAULT 'pendente',
    "repasseAsaasTransferId" TEXT,
    "repasseErro" TEXT,
    "repasseEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContratoSergipePagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContratoSergipePagamento_asaasPaymentId_key" ON "ContratoSergipePagamento"("asaasPaymentId");

-- CreateIndex
CREATE INDEX "ContratoSergipePagamento_contratoId_idx" ON "ContratoSergipePagamento"("contratoId");

-- AddForeignKey
ALTER TABLE "ContratoSergipePagamento" ADD CONSTRAINT "ContratoSergipePagamento_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "ContratoSergipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

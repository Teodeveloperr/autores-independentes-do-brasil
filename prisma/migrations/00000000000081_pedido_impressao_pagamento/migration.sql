-- Pagamento online do pedido de impressão (Asaas) e repasse de 50% ao Instituto. Só acrescenta colunas; os pedidos que já existem
-- (e os de kit) ficam com pagamentoStatus = 'isento' e continuam aparecendo normalmente.
ALTER TABLE "PedidoImpressao" ADD COLUMN "pagamentoStatus" TEXT NOT NULL DEFAULT 'isento',
ADD COLUMN "formaPagamento" TEXT,
ADD COLUMN "valorCentavos" INTEGER,
ADD COLUMN "valorLiquidoCentavos" INTEGER,
ADD COLUMN "token" TEXT,
ADD COLUMN "asaasPaymentId" TEXT,
ADD COLUMN "asaasInvoiceUrl" TEXT,
ADD COLUMN "pagoEm" TIMESTAMP(3),
ADD COLUMN "disponivelEm" TIMESTAMP(3),
ADD COLUMN "emailPagoEnviadoEm" TIMESTAMP(3),
ADD COLUMN "repasseStatus" TEXT,
ADD COLUMN "repasseValorCentavos" INTEGER,
ADD COLUMN "repasseAsaasTransferId" TEXT,
ADD COLUMN "repasseEm" TIMESTAMP(3),
ADD COLUMN "repasseErro" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "PedidoImpressao_token_key" ON "PedidoImpressao"("token");

-- CreateIndex
CREATE UNIQUE INDEX "PedidoImpressao_asaasPaymentId_key" ON "PedidoImpressao"("asaasPaymentId");

-- CreateIndex
CREATE INDEX "PedidoImpressao_pagamentoStatus_idx" ON "PedidoImpressao"("pagamentoStatus");

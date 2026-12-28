-- Cartão em até 3x no pedido de impressão: cada parcela é um pagamento próprio, e o repasse de 50% ao Instituto é feito por pagamento.
ALTER TABLE "PedidoImpressao" ADD COLUMN "parcelas" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "asaasInstallmentId" TEXT;

-- CreateTable
CREATE TABLE "PedidoImpressaoPagamento" (
    "id" TEXT NOT NULL,
    "pedidoId" TEXT NOT NULL,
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

    CONSTRAINT "PedidoImpressaoPagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PedidoImpressao_asaasInstallmentId_key" ON "PedidoImpressao"("asaasInstallmentId");

-- CreateIndex
CREATE UNIQUE INDEX "PedidoImpressaoPagamento_asaasPaymentId_key" ON "PedidoImpressaoPagamento"("asaasPaymentId");

-- CreateIndex
CREATE INDEX "PedidoImpressaoPagamento_pedidoId_idx" ON "PedidoImpressaoPagamento"("pedidoId");

-- AddForeignKey
ALTER TABLE "PedidoImpressaoPagamento" ADD CONSTRAINT "PedidoImpressaoPagamento_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "PedidoImpressao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

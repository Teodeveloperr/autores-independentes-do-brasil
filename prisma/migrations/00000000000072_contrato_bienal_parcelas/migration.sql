-- Contrato da Bienal do Rio: cartão em até 2x (Single e Standard). Colunas novas, os contratos existentes ficam com 1 parcela.
ALTER TABLE "ContratoBienal" ADD COLUMN "parcelas" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ContratoBienal" ADD COLUMN "asaasInstallmentId" TEXT;
CREATE UNIQUE INDEX "ContratoBienal_asaasInstallmentId_key" ON "ContratoBienal"("asaasInstallmentId");

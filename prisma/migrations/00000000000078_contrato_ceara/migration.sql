-- CreateTable
CREATE TABLE "ContratoCeara" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "numero" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "pacote" TEXT NOT NULL,
    "formaPagamento" TEXT NOT NULL,
    "parcelas" INTEGER NOT NULL DEFAULT 1,
    "valorTabelaCentavos" INTEGER NOT NULL DEFAULT 0,
    "descontoPercentual" INTEGER NOT NULL DEFAULT 0,
    "planoAssinante" TEXT,
    "valorCentavos" INTEGER NOT NULL,
    "textoVersao" TEXT NOT NULL,
    "tipoPessoa" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpfCnpj" TEXT NOT NULL,
    "representanteNome" TEXT,
    "representanteCpf" TEXT,
    "email" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "cep" TEXT NOT NULL,
    "endereco" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" TEXT NOT NULL,
    "autorId" TEXT,
    "codigoHash" TEXT,
    "codigoExpiraEm" TIMESTAMP(3),
    "codigoTentativas" INTEGER NOT NULL DEFAULT 0,
    "emailVerificadoEm" TIMESTAMP(3),
    "assinaturaPng" TEXT,
    "assinadoEm" TIMESTAMP(3),
    "assinaturaIp" TEXT,
    "assinaturaUserAgent" TEXT,
    "pdf" BYTEA,
    "pdfHash" TEXT,
    "asaasCustomerId" TEXT,
    "asaasPaymentId" TEXT,
    "asaasInstallmentId" TEXT,
    "asaasInvoiceUrl" TEXT,
    "valorLiquidoCentavos" INTEGER,
    "pagoEm" TIMESTAMP(3),
    "emailPagoEnviadoEm" TIMESTAMP(3),
    "enviosEmail" INTEGER NOT NULL DEFAULT 0,
    "agendaConflito" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContratoCeara_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContratoCearaReserva" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "horaInicio" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'reservado',
    "expiraEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContratoCearaReserva_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContratoCearaPagamento" (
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

    CONSTRAINT "ContratoCearaPagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContratoCeara_token_key" ON "ContratoCeara"("token");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoCeara_numero_key" ON "ContratoCeara"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoCeara_asaasPaymentId_key" ON "ContratoCeara"("asaasPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoCeara_asaasInstallmentId_key" ON "ContratoCeara"("asaasInstallmentId");

-- CreateIndex
CREATE INDEX "ContratoCeara_status_idx" ON "ContratoCeara"("status");

-- CreateIndex
CREATE INDEX "ContratoCearaReserva_dia_horaInicio_idx" ON "ContratoCearaReserva"("dia", "horaInicio");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoCearaReserva_contratoId_dia_horaInicio_key" ON "ContratoCearaReserva"("contratoId", "dia", "horaInicio");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoCearaPagamento_asaasPaymentId_key" ON "ContratoCearaPagamento"("asaasPaymentId");

-- CreateIndex
CREATE INDEX "ContratoCearaPagamento_contratoId_idx" ON "ContratoCearaPagamento"("contratoId");

-- AddForeignKey
ALTER TABLE "ContratoCearaReserva" ADD CONSTRAINT "ContratoCearaReserva_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "ContratoCeara"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContratoCearaPagamento" ADD CONSTRAINT "ContratoCearaPagamento_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "ContratoCeara"("id") ON DELETE CASCADE ON UPDATE CASCADE;


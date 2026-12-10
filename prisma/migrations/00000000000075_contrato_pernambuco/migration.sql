-- CreateTable
CREATE TABLE "ContratoPernambuco" (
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

    CONSTRAINT "ContratoPernambuco_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContratoPernambucoReserva" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "horaInicio" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'reservado',
    "expiraEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContratoPernambucoReserva_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContratoPernambucoPagamento" (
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

    CONSTRAINT "ContratoPernambucoPagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContratoPernambuco_token_key" ON "ContratoPernambuco"("token");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoPernambuco_numero_key" ON "ContratoPernambuco"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoPernambuco_asaasPaymentId_key" ON "ContratoPernambuco"("asaasPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoPernambuco_asaasInstallmentId_key" ON "ContratoPernambuco"("asaasInstallmentId");

-- CreateIndex
CREATE INDEX "ContratoPernambuco_status_idx" ON "ContratoPernambuco"("status");

-- CreateIndex
CREATE INDEX "ContratoPernambucoReserva_dia_horaInicio_idx" ON "ContratoPernambucoReserva"("dia", "horaInicio");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoPernambucoReserva_contratoId_dia_horaInicio_key" ON "ContratoPernambucoReserva"("contratoId", "dia", "horaInicio");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoPernambucoPagamento_asaasPaymentId_key" ON "ContratoPernambucoPagamento"("asaasPaymentId");

-- CreateIndex
CREATE INDEX "ContratoPernambucoPagamento_contratoId_idx" ON "ContratoPernambucoPagamento"("contratoId");

-- AddForeignKey
ALTER TABLE "ContratoPernambucoReserva" ADD CONSTRAINT "ContratoPernambucoReserva_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "ContratoPernambuco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContratoPernambucoPagamento" ADD CONSTRAINT "ContratoPernambucoPagamento_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "ContratoPernambuco"("id") ON DELETE CASCADE ON UPDATE CASCADE;


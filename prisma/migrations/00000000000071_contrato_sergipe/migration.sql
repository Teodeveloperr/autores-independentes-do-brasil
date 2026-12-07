-- Contrato da 2ª Bienal do Livro de Sergipe 2027: tabelas novas, nada muda nas existentes.
CREATE TABLE "ContratoSergipe" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "numero" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "pacote" TEXT NOT NULL,
    "formaPagamento" TEXT NOT NULL,
    "parcelas" INTEGER NOT NULL DEFAULT 1,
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

    CONSTRAINT "ContratoSergipe_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContratoSergipeReserva" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "horaInicio" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'reservado',
    "expiraEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContratoSergipeReserva_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContratoSergipe_token_key" ON "ContratoSergipe"("token");
CREATE UNIQUE INDEX "ContratoSergipe_numero_key" ON "ContratoSergipe"("numero");
CREATE UNIQUE INDEX "ContratoSergipe_asaasPaymentId_key" ON "ContratoSergipe"("asaasPaymentId");
CREATE UNIQUE INDEX "ContratoSergipe_asaasInstallmentId_key" ON "ContratoSergipe"("asaasInstallmentId");
CREATE INDEX "ContratoSergipe_status_idx" ON "ContratoSergipe"("status");
CREATE UNIQUE INDEX "ContratoSergipeReserva_contratoId_dia_horaInicio_key" ON "ContratoSergipeReserva"("contratoId", "dia", "horaInicio");
CREATE INDEX "ContratoSergipeReserva_dia_horaInicio_idx" ON "ContratoSergipeReserva"("dia", "horaInicio");

ALTER TABLE "ContratoSergipeReserva" ADD CONSTRAINT "ContratoSergipeReserva_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "ContratoSergipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

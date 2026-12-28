-- Frete estimado do pedido de impressão: CEP de entrega, valor cotado e a opção escolhida. Só acrescenta colunas anuláveis.
ALTER TABLE "PedidoImpressao" ADD COLUMN "cepEntrega" TEXT,
ADD COLUMN "freteCentavos" INTEGER,
ADD COLUMN "freteServico" TEXT;

import "server-only";
import type { ContratoPernambucoPagamento } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { criarTransferenciaPix } from "@/lib/asaas";
import { PERNAMBUCO_PIX_PARCEIRO, valorParceiroPernambucoCentavos } from "./config";

// Repasse do contrato da Bienal de Pernambuco: de cada pagamento recebido (à vista ou uma parcela do cartão em 2x),
// 90% vai por Pix para o parceiro (Instituto Palavra que Liberta) e 10% fica com a plataforma. Mesmo desenho
// do kit da Bienal (lib/repasseParceiro.ts) e do prêmio (lib/premioPagamento.ts).

function chavePix(): { chave: string; tipo: string } {
  return { chave: process.env.PERNAMBUCO_PIX_CHAVE || PERNAMBUCO_PIX_PARCEIRO.chave, tipo: process.env.PERNAMBUCO_PIX_TIPO || PERNAMBUCO_PIX_PARCEIRO.tipo };
}

/**
 * Registra um pagamento recebido do contrato (à vista ou uma parcela). Chamado a cada PAYMENT_CONFIRMED/PAYMENT_RECEIVED:
 * o primeiro cria a linha; o PAYMENT_RECEIVED (saldo disponível na Asaas: no Pix na hora, no cartão semanas depois) só
 * preenche disponivelEm, que libera o repasse. No Pix o repasse sai logo em seguida; no cartão, pelo cron diário.
 * O webhook nunca falha por causa do repasse.
 */
export async function registrarPagamentoPernambuco(
  contratoId: string,
  cobranca: { id: string; valueCentavos: number; netValueCentavos: number | null },
  evento: string
): Promise<void> {
  const contrato = await prisma.contratoPernambuco.findUnique({ where: { id: contratoId }, select: { formaPagamento: true } });
  const disponivel = evento === "PAYMENT_RECEIVED" ? new Date() : null;
  const existente = await prisma.contratoPernambucoPagamento.findUnique({ where: { asaasPaymentId: cobranca.id } });

  if (!existente) {
    try {
      await prisma.contratoPernambucoPagamento.create({
        data: {
          contratoId,
          asaasPaymentId: cobranca.id,
          formaPagamento: contrato?.formaPagamento ?? "cartao",
          valorCentavos: cobranca.valueCentavos,
          valorLiquidoCentavos: cobranca.netValueCentavos,
          disponivelEm: disponivel,
          repasseValorCentavos: valorParceiroPernambucoCentavos(cobranca.valueCentavos),
        },
      });
    } catch {
      // Dois eventos do mesmo pagamento ao mesmo tempo: o outro criou primeiro, segue para a atualização.
    }
  }

  if (disponivel) {
    await prisma.contratoPernambucoPagamento.updateMany({
      where: { asaasPaymentId: cobranca.id, disponivelEm: null },
      data: { disponivelEm: disponivel, ...(cobranca.netValueCentavos != null ? { valorLiquidoCentavos: cobranca.netValueCentavos } : {}) },
    });
    try {
      const pagamento = await prisma.contratoPernambucoPagamento.findUnique({ where: { asaasPaymentId: cobranca.id } });
      if (pagamento?.formaPagamento === "pix") await processarRepassePernambuco(pagamento);
    } catch (err) {
      console.error(`[contrato-pernambuco] Falha ao repassar na hora o Pix do pagamento ${cobranca.id} (o cron tenta de novo):`, err);
    }
  }
}

/**
 * Repassa ao parceiro, por Pix, 90% de um pagamento de contrato. Antes de transferir, "reserva" o pagamento (status
 * "processando"), para duas execuções ao mesmo tempo nunca pagarem duas vezes; se a transferência falhar, volta
 * para "erro" e o próximo cron tenta de novo.
 */
export async function processarRepassePernambuco(pagamento: ContratoPernambucoPagamento): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (pagamento.repasseStatus === "transferido" || pagamento.repasseStatus === "cancelado") return { ok: true };
  if (!pagamento.disponivelEm) return { ok: false, erro: "Pagamento ainda não está disponível para movimentação na Asaas." };

  const reserva = await prisma.contratoPernambucoPagamento.updateMany({
    where: { id: pagamento.id, repasseStatus: { in: ["pendente", "erro"] } },
    data: { repasseStatus: "processando" },
  });
  if (reserva.count === 0) return { ok: false, erro: "Repasse já está em andamento." };

  // Teto de segurança: nunca repassa mais que 90% do que foi realmente pago.
  const valor = Math.min(pagamento.repasseValorCentavos, valorParceiroPernambucoCentavos(pagamento.valorCentavos));
  const { chave, tipo } = chavePix();
  const transferencia = await criarTransferenciaPix({
    valueCentavos: valor,
    pixKey: chave,
    pixKeyType: tipo,
    description: `Repasse contrato Bienal Pernambuco - ${pagamento.id.slice(-6)}`,
    externalReference: `pernambuco-${pagamento.id}`,
  });

  if (!transferencia) {
    const erro = "Falha ao criar transferência na Asaas.";
    await prisma.contratoPernambucoPagamento.update({ where: { id: pagamento.id }, data: { repasseStatus: "erro", repasseErro: erro } });
    return { ok: false, erro };
  }

  await prisma.contratoPernambucoPagamento.update({
    where: { id: pagamento.id },
    data: { repasseStatus: "transferido", repasseAsaasTransferId: transferencia.id, repasseValorCentavos: valor, repasseEm: new Date(), repasseErro: null },
  });
  return { ok: true };
}

/** Repasses prontos para sair (pagos, com saldo disponível). Chamado pelo cron diário. */
export async function repassarPagamentosPernambucoDisponiveis(): Promise<{ processados: number; liberados: number }> {
  const pendentes = await prisma.contratoPernambucoPagamento.findMany({
    where: { repasseStatus: { in: ["pendente", "erro"] }, disponivelEm: { not: null } },
  });
  let liberados = 0;
  for (const p of pendentes) {
    const r = await processarRepassePernambuco(p);
    if (r.ok) liberados++;
  }
  return { processados: pendentes.length, liberados };
}

/**
 * Pagamento de contrato estornado/contestado: o repasse que ainda não saiu é cancelado; o que já saiu não volta
 * sozinho e fica com aviso para o admin. Devolve true se a cobrança era de um contrato de Pernambuco.
 */
export async function cancelarRepassePernambucoEstornado(asaasPaymentId: string, evento: string): Promise<boolean> {
  const pagamento = await prisma.contratoPernambucoPagamento.findUnique({ where: { asaasPaymentId } });
  if (!pagamento) return false;
  await prisma.contratoPernambucoPagamento.updateMany({ where: { id: pagamento.id, repasseStatus: { in: ["pendente", "erro", "processando"] } }, data: { repasseStatus: "cancelado" } });
  await prisma.contratoPernambucoPagamento.updateMany({
    where: { id: pagamento.id, repasseStatus: "transferido" },
    data: { repasseErro: `Pagamento estornado/contestado depois do repasse (${evento}). Conferir e cobrar do parceiro.` },
  });
  console.error(`[contrato-pernambuco] Pagamento ${asaasPaymentId} ${evento}: repasse cancelado ou sinalizado. Conferir com o cliente e com o parceiro.`);
  return true;
}

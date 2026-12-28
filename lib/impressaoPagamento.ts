import "server-only";
import type { PedidoImpressaoPagamento } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { buscarCobranca, cancelarCobranca, cancelarParcelamento, criarTransferenciaPix } from "@/lib/asaas";
import { sendPedidoImpressaoAutorEmail, sendPedidoImpressaoEquipeEmail } from "@/lib/email";
import { apagarArquivosPrivados } from "@/lib/ebookStorage";
import { numeroDoPedidoImpressao, repasseInstitutoImpressaoCentavos, tamanhoLegivel } from "@/lib/impressao";
import { linhasDoPedido, linksDoPedido, novoTokenDePedido } from "@/lib/impressaoPedido";
import { formatarReais } from "@/lib/precoImpressao";
import { PREMIO_NACIONAL_PIX_INSTITUTO } from "@/lib/premioNacional";

// Pagamento do pedido de impressão pela plataforma (Pix ou cartão à vista, Asaas), com o frete somado ao valor dos livros.
// O pedido nasce "aguardando" e FICA ESCONDIDO do admin e da equipe; o webhook da Asaas o marca como pago, e só então a
// equipe recebe o e-mail com os arquivos. Do valor pago, 50% vão por Pix ao Instituto (Pix: na hora; cartão: cerca de 32
// dias, quando o saldo fica disponível, pelo cron) e 50% ficam com a plataforma, que arca com as tarifas da Asaas.

const DIAS_ABANDONADO = 3;
const DIAS_ARQUIVOS_NAO_PAGOS = 14;

function dataHoraBrasil(d: Date): string {
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Chamado a cada PAYMENT_CONFIRMED / PAYMENT_RECEIVED da cobrança de um pedido. O primeiro marca o pedido como pago e avisa a
 * equipe; o PAYMENT_RECEIVED (saldo disponível na Asaas) só preenche disponivelEm, que libera o repasse. O valor do repasse é fixo:
 * 50% do valor pago. No Pix o repasse sai logo em seguida; no cartão, pelo cron diário.
 */
export async function registrarPagamentoImpressao(
  pedidoId: string,
  cobranca: { id: string; valueCentavos: number; netValueCentavos: number | null },
  evento: string
): Promise<void> {
  // Só o primeiro aviso marca o pedido como pago (no cartão parcelado a Asaas avisa uma vez por parcela). O valor do pedido continua o total.
  await prisma.pedidoImpressao.updateMany({
    where: { id: pedidoId, pagoEm: null, pagamentoStatus: { in: ["aguardando", "cancelado"] } },
    data: { pagamentoStatus: "pago", pagoEm: new Date() },
  });

  // Uma linha por pagamento recebido (à vista ou parcela), cada uma com o seu repasse de 50%.
  const pedido = await prisma.pedidoImpressao.findUnique({ where: { id: pedidoId }, select: { formaPagamento: true } });
  const disponivel = evento === "PAYMENT_RECEIVED" ? new Date() : null;
  if (!(await prisma.pedidoImpressaoPagamento.findUnique({ where: { asaasPaymentId: cobranca.id } }))) {
    try {
      await prisma.pedidoImpressaoPagamento.create({
        data: {
          pedidoId,
          asaasPaymentId: cobranca.id,
          formaPagamento: pedido?.formaPagamento ?? "cartao",
          valorCentavos: cobranca.valueCentavos,
          valorLiquidoCentavos: cobranca.netValueCentavos,
          disponivelEm: disponivel,
          repasseValorCentavos: repasseInstitutoImpressaoCentavos(cobranca.valueCentavos),
        },
      });
    } catch {
      // Dois avisos do mesmo pagamento ao mesmo tempo: o outro criou primeiro.
    }
  }
  if (disponivel) {
    await prisma.pedidoImpressaoPagamento.updateMany({
      where: { asaasPaymentId: cobranca.id, disponivelEm: null },
      data: { disponivelEm: disponivel, ...(cobranca.netValueCentavos != null ? { valorLiquidoCentavos: cobranca.netValueCentavos } : {}) },
    });
  }

  await garantirEmailsImpressaoPago(pedidoId);

  // Pix: o saldo cai na hora, então o repasse sai agora. Se falhar, o cron tenta de novo; o webhook nunca falha por isso.
  if (disponivel) {
    try {
      const pagamento = await prisma.pedidoImpressaoPagamento.findUnique({ where: { asaasPaymentId: cobranca.id } });
      if (pagamento?.formaPagamento === "pix") await processarRepasseImpressao(pagamento);
    } catch (err) {
      console.error(`[impressao] Falha ao repassar na hora o Pix ${cobranca.id} (o cron tenta de novo):`, err);
    }
  }
}

/**
 * Avisa a equipe (com os links dos arquivos) e a pessoa, uma única vez, de que o pedido foi pago. Gera um token novo de download,
 * porque o do envio não foi guardado. Se o e-mail da equipe falhar, libera a trava para tentar de novo.
 */
export async function garantirEmailsImpressaoPago(pedidoId: string): Promise<void> {
  const trava = await prisma.pedidoImpressao.updateMany({
    where: { id: pedidoId, pagamentoStatus: "pago", emailPagoEnviadoEm: null },
    data: { emailPagoEnviadoEm: new Date() },
  });
  if (trava.count === 0) return;

  const pedido = await prisma.pedidoImpressao.findUnique({ where: { id: pedidoId }, include: { author: { select: { nome: true, email: true } } } });
  if (!pedido) return;

  const nome = pedido.author?.nome ?? pedido.contatoNome ?? "—";
  const email = pedido.author?.email ?? pedido.contatoEmail ?? "";
  const numeroTexto = numeroDoPedidoImpressao(pedido.numero);

  const { token, hash } = novoTokenDePedido();
  await prisma.pedidoImpressao.update({ where: { id: pedido.id }, data: { tokenHash: hash } });
  const links = linksDoPedido(token);

  const linhas: Array<[string, string]> = [
    ...linhasDoPedido(pedido),
    ["Total do pedido (livros + frete)", formatarReais(pedido.valorCentavos ?? 0)],
    ["Forma de pagamento", `${pedido.formaPagamento === "pix" ? "Pix" : pedido.parcelas > 1 ? `Cartão de crédito em ${pedido.parcelas}x` : "Cartão de crédito à vista"}, confirmado em ${dataHoraBrasil(pedido.pagoEm ?? new Date())}`],
  ];

  try {
    await sendPedidoImpressaoEquipeEmail({
      numeroTexto,
      autorNome: pedido.authorId ? nome : `${nome} (sem cadastro na plataforma)`,
      autorEmail: email,
      autorTelefone: pedido.contatoTelefone,
      especificacoes: linhas,
      observacoes: pedido.observacoes,
      capa: { nome: pedido.capaNome, tamanho: tamanhoLegivel(pedido.capaBytes), url: links.capa },
      miolo: { nome: pedido.mioloNome, tamanho: tamanhoLegivel(pedido.mioloBytes), url: links.miolo },
      pago: true,
    });
  } catch (err) {
    console.error(`[impressao] Falha ao avisar a equipe do pedido pago ${numeroTexto}:`, err);
    await prisma.pedidoImpressao.update({ where: { id: pedido.id }, data: { emailPagoEnviadoEm: null } });
    return;
  }
  if (email) {
    await sendPedidoImpressaoAutorEmail(email, { numeroTexto, autorNome: nome, especificacoes: linhas, pago: true }).catch((err) =>
      console.error(`[impressao] Falha ao enviar a confirmação de pagamento do pedido ${numeroTexto}:`, err)
    );
  }
}

/** Chave Pix do Instituto: a padrão, ou a das variáveis de ambiente (as mesmas dos prêmios). */
function chavePixInstituto(): { chave: string; tipo: string } {
  return { chave: process.env.PREMIO_PIX_CHAVE || PREMIO_NACIONAL_PIX_INSTITUTO.chave, tipo: process.env.PREMIO_PIX_TIPO || PREMIO_NACIONAL_PIX_INSTITUTO.tipo };
}

/**
 * Repassa ao Instituto, por Pix, 50% de um pagamento recebido (à vista ou uma parcela). Só sai depois de o saldo estar disponível na Asaas.
 * Antes de transferir, "reserva" o pagamento (repasse "processando"), para duas execuções ao mesmo tempo nunca pagarem duas vezes;
 * se a transferência falhar, volta para "erro" e o próximo cron tenta de novo.
 */
export async function processarRepasseImpressao(pagamento: PedidoImpressaoPagamento): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (pagamento.repasseStatus === "transferido" || pagamento.repasseStatus === "cancelado") return { ok: true };
  if (!pagamento.disponivelEm) return { ok: false, erro: "Pagamento ainda não está disponível para movimentação na Asaas." };

  const reserva = await prisma.pedidoImpressaoPagamento.updateMany({
    where: { id: pagamento.id, repasseStatus: { in: ["pendente", "erro"] } },
    data: { repasseStatus: "processando" },
  });
  if (reserva.count === 0) return { ok: false, erro: "Repasse já está em andamento." };

  // Teto de segurança: nunca repassa mais que 50% do que foi realmente pago, nem mais que o líquido conhecido.
  const valor = Math.min(pagamento.repasseValorCentavos, repasseInstitutoImpressaoCentavos(pagamento.valorCentavos), pagamento.valorLiquidoCentavos ?? pagamento.repasseValorCentavos);
  const { chave, tipo } = chavePixInstituto();
  const transferencia = await criarTransferenciaPix({
    valueCentavos: valor,
    pixKey: chave,
    pixKeyType: tipo,
    description: `Repasse impressao de livro - ${pagamento.id.slice(-6)}`,
    externalReference: `impressao-${pagamento.id}`,
  });

  if (!transferencia) {
    const erro = "Falha ao criar transferência na Asaas.";
    await prisma.pedidoImpressaoPagamento.update({ where: { id: pagamento.id }, data: { repasseStatus: "erro", repasseErro: erro } });
    return { ok: false, erro };
  }

  await prisma.pedidoImpressaoPagamento.update({
    where: { id: pagamento.id },
    data: { repasseStatus: "transferido", repasseAsaasTransferId: transferencia.id, repasseValorCentavos: valor, repasseEm: new Date(), repasseErro: null },
  });
  return { ok: true };
}

/** Repasses prontos para sair (pagamentos com saldo disponível). Chamado pelo cron diário. */
export async function repassarPedidosImpressaoDisponiveis(): Promise<{ processados: number; liberados: number }> {
  const pendentes = await prisma.pedidoImpressaoPagamento.findMany({ where: { repasseStatus: { in: ["pendente", "erro"] }, disponivelEm: { not: null } } });
  let liberados = 0;
  for (const p of pendentes) {
    const r = await processarRepasseImpressao(p);
    if (r.ok) liberados++;
  }
  return { processados: pendentes.length, liberados };
}

/** Pagamento estornado ou contestado: o pedido deixa de constar como pago; a equipe acerta o resto (devolução e eventual repasse). */
export async function marcarPedidoImpressaoEstornado(pedidoId: string, asaasPaymentId: string, evento: string): Promise<void> {
  await prisma.pedidoImpressao.update({ where: { id: pedidoId }, data: { pagamentoStatus: "estornado" } });
  await prisma.pedidoImpressaoPagamento.updateMany({ where: { asaasPaymentId, repasseStatus: { in: ["pendente", "erro", "processando"] } }, data: { repasseStatus: "cancelado" } });
  await prisma.pedidoImpressaoPagamento.updateMany({
    where: { asaasPaymentId, repasseStatus: "transferido" },
    data: { repasseErro: `Pagamento estornado/contestado depois do repasse (${evento}). Conferir e cobrar do Instituto.` },
  });
  console.error(`[impressao] Pedido ${pedidoId} ${evento}: marcado como estornado. Conferir com a pessoa, com a gráfica e com o Instituto.`);
}

/**
 * Pedidos que ficaram "aguardando" por dias (a pessoa desistiu na página de pagamento): cancela a cobrança de verdade na Asaas e
 * marca como cancelado, mas só se a Asaas confirmar que ainda não foi paga.
 */
export async function cancelarPedidosImpressaoAbandonados(): Promise<number> {
  const limite = new Date(Date.now() - DIAS_ABANDONADO * 24 * 60 * 60 * 1000);
  const abandonados = await prisma.pedidoImpressao.findMany({ where: { pagamentoStatus: "aguardando", createdAt: { lt: limite } } });
  let cancelados = 0;
  for (const pedido of abandonados) {
    if (pedido.asaasPaymentId) {
      const cobranca = await buscarCobranca(pedido.asaasPaymentId);
      if (!cobranca) continue;
      if (cobranca.status === "RECEIVED" || cobranca.status === "CONFIRMED") continue;
      // Parcelado: cancela o parcelamento inteiro, não só a primeira parcela.
      if (!(await (pedido.asaasInstallmentId ? cancelarParcelamento(pedido.asaasInstallmentId) : cancelarCobranca(pedido.asaasPaymentId)))) continue;
    }
    await prisma.pedidoImpressao.updateMany({ where: { id: pedido.id, pagamentoStatus: "aguardando" }, data: { pagamentoStatus: "cancelado" } });
    cancelados++;
  }
  return cancelados;
}

/**
 * Pedido cancelado por falta de pagamento há mais de 14 dias: apaga os PDFs (de 100 a 200 MB cada, não podem acumular) e o
 * registro, que nunca apareceu para a equipe. Pedido pago, de kit ou antigo nunca entra aqui.
 */
export async function limparPedidosImpressaoNaoPagos(): Promise<number> {
  const limite = new Date(Date.now() - DIAS_ARQUIVOS_NAO_PAGOS * 24 * 60 * 60 * 1000);
  const velhos = await prisma.pedidoImpressao.findMany({
    where: { pagamentoStatus: "cancelado", createdAt: { lt: limite } },
    select: { id: true, capaPath: true, mioloPath: true },
    take: 100,
  });
  let apagados = 0;
  for (const p of velhos) {
    try {
      await apagarArquivosPrivados([p.capaPath, p.mioloPath]);
      await prisma.pedidoImpressao.delete({ where: { id: p.id } });
      apagados++;
    } catch (err) {
      console.error(`[impressao] Falha ao limpar o pedido não pago ${p.id}:`, err);
    }
  }
  return apagados;
}

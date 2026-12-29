import { NextResponse } from "next/server";
import { atribuirSlugsFaltantes } from "@/lib/autorSlug";
import { ocultarAutoresDeEditorasVencidas } from "@/lib/editoraAutores";
import { prisma } from "@/lib/db";
import { processarRepasse, enviarConfirmacaoRecebimento } from "@/lib/repasse";
import { processarRepasseKit, processarRepasseParceiro } from "@/lib/repasseParceiro";
import { repassarPagamentosSergipeDisponiveis } from "@/lib/contratoSergipe/repasse";
import { repassarPagamentosPernambucoDisponiveis } from "@/lib/contratoPernambuco/repasse";
import { repassarPagamentosCearaDisponiveis } from "@/lib/contratoCeara/repasse";
import { cancelarInscricoesPremioAbandonadas, repassarInscricoesPremioDisponiveis } from "@/lib/premioPagamento";
import { cancelarInscricoesPremioNacionalAbandonadas, repassarInscricoesPremioNacionalDisponiveis } from "@/lib/premioNacionalPagamento";
import { cancelarPedidosImpressaoAbandonados, limparPedidosImpressaoNaoPagos, repassarPedidosImpressaoDisponiveis } from "@/lib/impressaoPagamento";
import { repassarEbooksDisponiveis } from "@/lib/pedidoEbook";
import { cancelarAutorizacaoPixAutomatico, cancelarAssinaturaAsaas, buscarCobranca, cancelarCobranca } from "@/lib/asaas";
import { sendPlanoConcedidoVencendoEmail, sendPlanoParceladoVencendoEmail, sendPlanoVencidoEmail, sendPremiumDescontinuadoEmail } from "@/lib/email";
import { CICLO_MESES, PLANOS_COM_BIENAL_NACIONAL, ehPlanoEditora, type CicloAssinatura } from "@/lib/plans";

const DIAS_LEMBRETE = 3;
const DIAS_LIBERACAO = 7;
const DIAS_CADASTRO_PENDENTE = 3;
const DIAS_PEDIDO_ABANDONADO = 3;
const DIAS_LEMBRETE_PARCELADO = 15;
// O Autor Premium antigo foi descontinuado: quem paga semestral ou anual é avisado 2 meses antes da próxima cobrança.
const DIAS_AVISO_PREMIUM_DESCONTINUADO = 60;
// Oportunidade (edital etc.) é apagada 48h depois de encerrado o último dia de inscrição.
// O prazo é guardado como meia-noite UTC do dia escolhido; o dia termina às 24h de Brasília
// (+24h +3h de fuso depois dessa meia-noite UTC), e aí soma as 48h.
const HORAS_OPORTUNIDADE_APOS_PRAZO = 24 + 3 + 48;

// "Sem assinatura ativa na Asaas": o Prisma não inclui campos vazios (NULL) em { not: "active" }, então os dois casos entram aqui.
const SEM_ASSINATURA_ATIVA = {
  AND: [
    { OR: [{ asaasSubscriptionStatus: null }, { asaasSubscriptionStatus: { not: "active" } }] },
    { OR: [{ asaasPixAutoStatus: null }, { asaasPixAutoStatus: { not: "active" } }] },
  ],
};

/** Avisa por e-mail que o plano venceu e a conta voltou para o Iniciante. Falha de envio não trava a rotina. */
async function avisarPlanoVencido(email: string, planoNome: string) {
  if (planoNome === "Iniciante") return;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  await sendPlanoVencidoEmail(email, { planoNome, assinarUrl: `${siteUrl}/assinatura`, ehEditora: ehPlanoEditora(planoNome) }).catch((err) =>
    console.error(`[cron] Falha ao enviar aviso de plano vencido para ${email}:`, err)
  );
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // Cadastros novos ainda sem o endereço amigável do perfil (/autor/nome-do-autor).
  await atribuirSlugsFaltantes().catch((err) => console.error("[cron] Falha ao gerar endereços de perfil:", err));

  const limiteLembrete = new Date(Date.now() - DIAS_LEMBRETE * 24 * 60 * 60 * 1000);
  const semConfirmacaoEnviada = await prisma.order.findMany({
    where: {
      status: { notIn: ["Aguardando pagamento", "Entregue", "Cancelado"] },
      confirmacaoTokenHash: null,
      createdAt: { lt: limiteLembrete },
    },
    include: { author: true },
  });
  for (const order of semConfirmacaoEnviada) {
    await enviarConfirmacaoRecebimento(order, order.author);
  }

  const limiteLiberacao = new Date(Date.now() - DIAS_LIBERACAO * 24 * 60 * 60 * 1000);
  const pendentes = await prisma.order.findMany({
    where: {
      confirmacaoTokenHash: { not: null },
      confirmacaoEnviadaEm: { lt: limiteLiberacao },
      repasseStatus: { not: "transferido" },
    },
    include: { author: true },
  });

  let liberados = 0;
  for (const order of pendentes) {
    const resultado = await processarRepasse(order, order.author);
    if (resultado.ok) {
      await prisma.order.update({ where: { id: order.id }, data: { status: "Entregue" } });
      liberados++;
    }
  }

  // E-books vendidos: o repasse não espera entrega nem confirmação de recebimento, só o saldo ficar
  // disponível na Asaas (cartão: D+32). Aqui é a nova tentativa das vendas que ainda não podiam sair.
  const repassesEbook = await repassarEbooksDisponiveis();

  // Fatia do parceiro em cada assinatura Premium+ (ver lib/repasseParceiro.ts) — só depende
  // de disponivelEm já estar preenchido, sem prazo de espera adicional (não tem confirmação
  // de recebimento física envolvida aqui, diferente do repasse de Order acima).
  const pagamentosParceiroPendentes = await prisma.subscriptionPayment.findMany({
    where: { plano: { in: ["Autor Premium+", "Autor Premium+ Nacional"] }, repasseParceiroStatus: { not: "transferido" }, disponivelEm: { not: null } },
  });
  let repassesParceiroLiberados = 0;
  for (const pagamento of pagamentosParceiroPendentes) {
    const resultado = await processarRepasseParceiro(pagamento);
    if (resultado.ok) repassesParceiroLiberados++;
  }

  // Fatia do parceiro (90%) em cada pagamento de kit da Bienal (ver lib/repasseParceiro.ts): sai assim que o saldo
  // fica disponível na Asaas, para a mesma chave Pix do Premium+.
  const pagamentosKitPendentes = await prisma.pedidoKitPagamento.findMany({
    where: { repasseStatus: { in: ["pendente", "erro"] }, disponivelEm: { not: null } },
  });
  let repassesKitLiberados = 0;
  for (const pagamento of pagamentosKitPendentes) {
    const resultado = await processarRepasseKit(pagamento);
    if (resultado.ok) repassesKitLiberados++;
  }

  // Contratos da Bienal de Sergipe: 90% de cada pagamento vai por Pix para o Instituto (ver lib/contratoSergipe/repasse.ts).
  const repassesSergipe = await repassarPagamentosSergipeDisponiveis();
  // Idem para os contratos da Bienal de Pernambuco.
  const repassesPernambuco = await repassarPagamentosPernambucoDisponiveis();
  // Idem para os contratos da Bienal do Ceará.
  const repassesCeara = await repassarPagamentosCearaDisponiveis();

  // Taxa de inscrição do prêmio paga pela plataforma: o valor líquido vai por Pix para o Instituto assim que o saldo
  // fica disponível na Asaas (cartão: cerca de 32 dias). E cobranças abandonadas são canceladas.
  const repassesPremio = await repassarInscricoesPremioDisponiveis();
  const inscricoesPremioCanceladas = await cancelarInscricoesPremioAbandonadas();
  const repassesPremioNacional = await repassarInscricoesPremioNacionalDisponiveis();
  const inscricoesPremioNacionalCanceladas = await cancelarInscricoesPremioNacionalAbandonadas();

  // Pedido de impressão de livro pago pelo site: repasse de 50% ao Instituto, cobranças abandonadas e arquivos de pedidos nunca pagos.
  const repassesImpressao = await repassarPedidosImpressaoDisponiveis();
  const pedidosImpressaoCancelados = await cancelarPedidosImpressaoAbandonados();
  const pedidosImpressaoLimpos = await limparPedidosImpressaoNaoPagos();

  // Pedidos criados no checkout mas nunca pagos (a pessoa desistiu antes de concluir o
  // pagamento) — cancela a cobrança de verdade na Asaas (senão a fatura continua válida e
  // um pagamento atrasado nela passaria despercebido) e só marca como "Cancelado" aqui se
  // a Asaas confirmar que ainda não foi pago; se por acaso já tiver sido pago (webhook que
  // falhou), não mexe, pra não arriscar perder um pagamento real.
  const limitePedidoAbandonado = new Date(Date.now() - DIAS_PEDIDO_ABANDONADO * 24 * 60 * 60 * 1000);
  const pedidosAbandonados = await prisma.order.findMany({
    where: { status: "Aguardando pagamento", createdAt: { lt: limitePedidoAbandonado } },
  });
  const gruposAbandonados = new Map<string, string>();
  for (const order of pedidosAbandonados) {
    if (order.grupoPedidoId && order.asaasPaymentId && !gruposAbandonados.has(order.grupoPedidoId)) {
      gruposAbandonados.set(order.grupoPedidoId, order.asaasPaymentId);
    }
  }

  let pedidosCancelados = 0;
  for (const [grupoPedidoId, asaasPaymentId] of gruposAbandonados) {
    const cobranca = await buscarCobranca(asaasPaymentId);
    if (!cobranca) continue;
    if (cobranca.status === "RECEIVED" || cobranca.status === "CONFIRMED") continue;

    const cancelou = await cancelarCobranca(asaasPaymentId);
    if (cancelou) {
      await prisma.order.updateMany({ where: { grupoPedidoId }, data: { status: "Cancelado" } });
      pedidosCancelados++;
    }
  }

  const limiteCadastroPendente = new Date(Date.now() - DIAS_CADASTRO_PENDENTE * 24 * 60 * 60 * 1000);
  const cadastrosAbandonados = await prisma.pendingSignup.findMany({
    where: { createdAt: { lt: limiteCadastroPendente } },
  });
  for (const pendente of cadastrosAbandonados) {
    if (pendente.asaasSubscriptionId) {
      await cancelarAssinaturaAsaas(pendente.asaasSubscriptionId);
    }
    if (pendente.asaasPixAutoAuthorizationId) {
      await cancelarAutorizacaoPixAutomatico(pendente.asaasPixAutoAuthorizationId);
    }
    await prisma.pendingSignup.delete({ where: { id: pendente.id } });
  }

  // Plano concedido pela equipe: um aviso, uma vez, 15 dias antes do fim (o marcador é o mesmo campo do lembrete de plano
  // parcelado, que essas contas não usam; o admin zera o marcador ao renovar a concessão).
  const siteUrlAviso = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const concedidosParaLembrar = await prisma.author.findMany({
    where: {
      planoConcedidoAdminAte: { lt: new Date(Date.now() + DIAS_LEMBRETE_PARCELADO * 24 * 60 * 60 * 1000), gt: new Date() },
      planoParceladoLembreteEnviadoEm: null,
      ...SEM_ASSINATURA_ATIVA,
    },
  });
  for (const author of concedidosParaLembrar) {
    await sendPlanoConcedidoVencendoEmail(author.email, {
      planoNome: author.plano,
      dataVencimento: author.planoConcedidoAdminAte!.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
      assinarUrl: `${siteUrlAviso}/assinatura`,
    }).catch((err) => console.error(`[cron] Falha ao enviar lembrete de plano concedido para ${author.email}:`, err));
    await prisma.author.update({ where: { id: author.id }, data: { planoParceladoLembreteEnviadoEm: new Date() } });
  }

  // Plano concedido manualmente pelo admin (sem cobrança/assinatura real por trás) vence
  // sozinho no prazo escolhido — volta pro Iniciante. Nunca mexe em quem tem assinatura
  // paga de verdade ativa (Checkout ou Pix Automático): essa é controlada pela Asaas, não
  // por esse prazo administrativo.
  const planosAdminVencidos = await prisma.author.findMany({
    where: {
      planoConcedidoAdminAte: { lt: new Date() },
      ...SEM_ASSINATURA_ATIVA,
    },
  });
  for (const author of planosAdminVencidos) {
    await prisma.author.update({
      where: { id: author.id },
      data: { plano: "Iniciante", planoConcedidoAdminCiclo: null, planoConcedidoAdminAte: null, planoParceladoLembreteEnviadoEm: null },
    });
    await avisarPlanoVencido(author.email, author.plano);
  }

  await prisma.opportunity.deleteMany({
    where: { prazoFinal: { lt: new Date(Date.now() - HORAS_OPORTUNIDADE_APOS_PRAZO * 60 * 60 * 1000) } },
  });

  // Contratos da Bienal: quem preencheu os dados e nunca assinou é apagado depois de 2 dias
  // (guarda CPF e endereço sem necessidade). As reservas de horário vão junto, em cascata.
  // Contratos assinados e ainda não pagos ficam: se a pessoa pagar depois, a agenda dela continua lá.
  await prisma.contratoBienal.deleteMany({
    where: { status: "rascunho", createdAt: { lt: new Date(Date.now() - 48 * 60 * 60 * 1000) } },
  });

  // Plano comprado parcelado no cartão (sem assinatura recorrente por trás — ver
  // asaasParceladoInstallmentId) não renova sozinho: manda um lembrete uma vez, perto do
  // vencimento, e derruba pro Iniciante quando vencer de fato, se ninguém renovar antes.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const limiteLembreteParcelado = new Date(Date.now() + DIAS_LEMBRETE_PARCELADO * 24 * 60 * 60 * 1000);
  const parceladosParaLembrar = await prisma.author.findMany({
    where: {
      asaasParceladoInstallmentId: { not: null },
      planoParceladoAte: { lt: limiteLembreteParcelado, gt: new Date() },
      planoParceladoLembreteEnviadoEm: null,
    },
  });
  for (const author of parceladosParaLembrar) {
    await sendPlanoParceladoVencendoEmail(author.email, {
      planoNome: author.plano,
      dataVencimento: author.planoParceladoAte!.toLocaleDateString("pt-BR"),
      renovarUrl: `${siteUrl}/assinatura`,
    }).catch((err) => console.error(`[cron] Falha ao enviar lembrete de plano parcelado para ${author.email}:`, err));
    await prisma.author.update({ where: { id: author.id }, data: { planoParceladoLembreteEnviadoEm: new Date() } });
  }

  const parceladosVencidos = await prisma.author.findMany({
    where: { asaasParceladoInstallmentId: { not: null }, planoParceladoAte: { lt: new Date() } },
  });
  for (const author of parceladosVencidos) {
    await avisarPlanoVencido(author.email, author.plano);
    await prisma.author.update({
      where: { id: author.id },
      data: {
        plano: "Iniciante",
        asaasParceladoInstallmentId: null,
        planoParceladoAte: null,
        planoParceladoLembreteEnviadoEm: null,
      },
    });
  }

  // Autor Premium (plano antigo) com cobrança recorrente semestral ou anual: 2 meses antes da próxima cobrança, um e-mail
  // avisa que o plano foi descontinuado e convida a ativar o Premium Nacional. A próxima cobrança é calculada a partir do
  // último pagamento registrado. O envio fica marcado em planoParceladoLembreteEnviadoEm (campo sem uso para quem é
  // recorrente) e só se repete num ciclo novo, depois de um pagamento mais recente que o aviso.
  const premiumRecorrentes = await prisma.author.findMany({
    where: {
      plano: "Autor Premium",
      status: "ativo",
      asaasParceladoInstallmentId: null,
      planoCiclo: { in: ["semestral", "anual"] },
      OR: [{ mpSubscriptionStatus: "authorized" }, { asaasSubscriptionStatus: "active" }, { asaasPixAutoStatus: "active" }],
    },
    select: { id: true, email: true, planoCiclo: true, planoParceladoLembreteEnviadoEm: true },
  });
  let avisosPremiumDescontinuado = 0;
  for (const author of premiumRecorrentes) {
    const ultimo = await prisma.subscriptionPayment.findFirst({ where: { authorId: author.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const meses = CICLO_MESES[author.planoCiclo as CicloAssinatura];
    if (!ultimo || !meses) continue;
    const proximaCobranca = new Date(ultimo.createdAt);
    proximaCobranca.setMonth(proximaCobranca.getMonth() + meses);
    const dentroDoAviso = proximaCobranca.getTime() > Date.now() && proximaCobranca.getTime() - Date.now() <= DIAS_AVISO_PREMIUM_DESCONTINUADO * 24 * 60 * 60 * 1000;
    const jaAvisouNesseCiclo = author.planoParceladoLembreteEnviadoEm !== null && author.planoParceladoLembreteEnviadoEm > ultimo.createdAt;
    if (!dentroDoAviso || jaAvisouNesseCiclo) continue;
    await sendPremiumDescontinuadoEmail(author.email, { dataRenovacao: proximaCobranca.toLocaleDateString("pt-BR"), assinarUrl: `${siteUrl}/assinatura` })
      .then(async () => {
        await prisma.author.update({ where: { id: author.id }, data: { planoParceladoLembreteEnviadoEm: new Date() } });
        avisosPremiumDescontinuado++;
      })
      .catch((err) => console.error(`[cron] Falha ao enviar aviso de Premium descontinuado para ${author.email}:`, err));
  }

  // Quem deixou o Premium+ perde o horário da Bienal (a agenda já ignorava; aqui a linha é apagada).
  const reservasBienalLiberadas = await prisma.reservaBienalPremiumPlus.deleteMany({
    where: { author: { OR: [{ plano: { not: "Autor Premium+" } }, { status: { not: "ativo" } }] } },
  });

  // Quem deixou o Premium Nacional (venceu e não renovou, ou foi bloqueado) perde as vagas nas bienais.
  const reservasNacionalLiberadas = await prisma.reservaBienalNacional.deleteMany({
    where: { author: { OR: [{ plano: { notIn: PLANOS_COM_BIENAL_NACIONAL } }, { status: { not: "ativo" } }] } },
  });

  // Autores cadastrados por uma editora saem do site quando o plano da editora vence.
  const autoresDeEditoraOcultados = await ocultarAutoresDeEditorasVencidas();

  return NextResponse.json({
    autoresDeEditoraOcultados,
    reservasNacionalLiberadas: reservasNacionalLiberadas.count,
    avisosPremiumDescontinuado,
    reservasBienalLiberadas: reservasBienalLiberadas.count,
    lembretes: semConfirmacaoEnviada.length,
    processados: pendentes.length,
    liberados,
    repassesEbookTentados: repassesEbook.tentados,
    repassesEbookLiberados: repassesEbook.repassados,
    repassesParceiroProcessados: pagamentosParceiroPendentes.length,
    repassesParceiroLiberados,
    repassesKitProcessados: pagamentosKitPendentes.length,
    repassesKitLiberados,
    repassesSergipeProcessados: repassesSergipe.processados,
    repassesSergipeLiberados: repassesSergipe.liberados,
    repassesPernambucoProcessados: repassesPernambuco.processados,
    repassesCearaProcessados: repassesCeara.processados,
    repassesPernambucoLiberados: repassesPernambuco.liberados,
    repassesCearaLiberados: repassesCeara.liberados,
    repassesPremioProcessados: repassesPremio.processados,
    repassesPremioLiberados: repassesPremio.liberados,
    inscricoesPremioCanceladas,
    repassesPremioNacionalProcessados: repassesPremioNacional.processados,
    repassesPremioNacionalLiberados: repassesPremioNacional.liberados,
    inscricoesPremioNacionalCanceladas,
    repassesImpressaoProcessados: repassesImpressao.processados,
    repassesImpressaoLiberados: repassesImpressao.liberados,
    pedidosImpressaoCancelados,
    pedidosImpressaoLimpos,
    pedidosCancelados,
    cadastrosPendentesLimpos: cadastrosAbandonados.length,
    planosAdminVencidos: planosAdminVencidos.length,
    lembretesParceladoEnviados: parceladosParaLembrar.length,
    planosParceladosVencidos: parceladosVencidos.length,
  });
}

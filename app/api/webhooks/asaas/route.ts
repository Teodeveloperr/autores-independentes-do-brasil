import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verificarWebhookAsaas, buscarCobranca } from "@/lib/asaas";
import { sendOrderConfirmationEmail, sendNewSaleEmail, sendNovaCobrancaAssinaturaEmail, sendWelcomeEmail } from "@/lib/email";
import { marcarContratoPago } from "@/lib/contrato/servico";
import { marcarContratoPago as marcarContratoSergipePago } from "@/lib/contratoSergipe/servico";
import { cancelarRepasseSergipeEstornado, registrarPagamentoSergipe } from "@/lib/contratoSergipe/repasse";
import { registrarAvisoAdmin } from "@/lib/avisosAdmin";
import { marcarContratoPago as marcarContratoPernambucoPago } from "@/lib/contratoPernambuco/servico";
import { marcarContratoPago as marcarContratoCearaPago } from "@/lib/contratoCeara/servico";
import { cancelarRepassePernambucoEstornado, registrarPagamentoPernambuco } from "@/lib/contratoPernambuco/repasse";
import { cancelarRepasseCearaEstornado, registrarPagamentoCeara } from "@/lib/contratoCeara/repasse";
import { marcarPedidoKitPago, registrarPagamentoKit } from "@/lib/kitsServico";
import { marcarInscricaoPremioEstornada, registrarPagamentoPremio } from "@/lib/premioPagamento";
import { marcarInscricaoPremioNacionalEstornada, registrarPagamentoPremioNacional } from "@/lib/premioNacionalPagamento";
import { marcarPedidoImpressaoEstornado, registrarPagamentoImpressao } from "@/lib/impressaoPagamento";
import { ehEbook } from "@/lib/ebook";
import { entregarEbooksDoPedido, repassarEbooksDisponiveis, revogarEbooksDoPedido } from "@/lib/pedidoEbook";
import { valorParceiroPlanoCentavos, planoTemRepasseParceiro, ehPremiumPlusOuNacional, ehPremiumOuNacional, CICLO_MESES, type CicloAssinatura } from "@/lib/plans";

// Formata a data de vencimento que a Asaas devolve ("YYYY-MM-DD") pro padrão brasileiro —
// usado no e-mail de nova cobrança. Cai no formato de hoje só se a Asaas não mandar a data
// (não deveria acontecer, mas evita um e-mail sem data nenhuma).
function formatarDataVencimento(dueDate: string | null): string {
  if (!dueDate) return new Date().toLocaleDateString("pt-BR");
  return new Date(dueDate).toLocaleDateString("pt-BR");
}

// Validade de um plano comprado parcelado (não tem assinatura recorrente por trás — ver
// contexto no topo de lib/assinatura.ts) — hoje + a duração do ciclo comprado.
function calcularPlanoParceladoAte(ciclo: string | null): Date | null {
  const meses = ciclo ? CICLO_MESES[ciclo as CicloAssinatura] : undefined;
  if (!meses) return null;
  const ate = new Date();
  ate.setMonth(ate.getMonth() + meses);
  return ate;
}

function brlAviso(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const EVENTOS_PAGO = new Set(["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"]);
// Dinheiro devolvido ao comprador (estorno) ou contestado no cartão (chargeback).
const EVENTOS_ESTORNO = new Set(["PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED"]);

// Marca, já na criação do SubscriptionPayment, quanto desse pagamento cabe ao parceiro do
// Premium+ (ver lib/repasseParceiro.ts, que efetivamente transfere via cron depois que
// disponivelEm for preenchido) — pros outros planos não grava nada.
function repasseParceiroDataNaCriacao(plano: string, valorPagoCentavos: number) {
  return planoTemRepasseParceiro(plano) ? { repasseParceiroValorCentavos: valorParceiroPlanoCentavos(plano, valorPagoCentavos) } : {};
}

// Autor que vira Premium ou Premium+ (cadastro novo ou upgrade) vê, na próxima vez que
// entrar no painel, um popup de agradecimento convidando pro grupo do WhatsApp certo pro
// plano dele (ver AgradecimentoGrupoPopup e marcarAgradecimentoGrupoVisto) — Essencial e
// Iniciante não têm grupo, não mexe nesse campo.
function agradecimentoGrupoDataNaAtivacao(plano: string) {
  return ehPremiumOuNacional(plano) || ehPremiumPlusOuNacional(plano) ? { agradecimentoGrupoWhatsappVisto: false } : {};
}
const EVENTOS_PIX_AUTO_ATIVADO = new Set(["PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED"]);
const EVENTOS_PIX_AUTO_ENCERRADO: Record<string, string> = {
  PIX_AUTOMATIC_RECURRING_AUTHORIZATION_EXPIRED: "expired",
  PIX_AUTOMATIC_RECURRING_AUTHORIZATION_REFUSED: "refused",
  PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED: "cancelled",
};

// Não confirmei o formato exato do payload da Asaas pra esses eventos (não achei na
// documentação) — tenta os caminhos mais prováveis e loga o corpo cru se não achar.
function extrairIdAutorizacaoPix(body: Record<string, unknown>): string | null {
  const candidatos = [
    (body as { pixAutomaticAuthorization?: { id?: string } }).pixAutomaticAuthorization?.id,
    (body as { authorization?: { id?: string } }).authorization?.id,
    (body as { id?: string }).id,
  ];
  const encontrado = candidatos.find((c) => typeof c === "string" && c.length > 0);
  if (!encontrado) {
    console.error("[asaas] Não achei o id da autorização Pix Automático no payload do webhook:", JSON.stringify(body));
    return null;
  }
  return encontrado;
}

export async function POST(request: NextRequest) {
  const token = request.headers.get("asaas-access-token");
  if (!verificarWebhookAsaas(token)) {
    console.error("[asaas] Webhook rejeitado: token inválido ou não configurado.");
    return NextResponse.json({ status: "invalid token" }, { status: 401 });
  }

  let body: { event?: string; payment?: { id?: string } } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const evento = body.event || "";

  if (EVENTOS_PIX_AUTO_ATIVADO.has(evento)) {
    const authorizationId = extrairIdAutorizacaoPix(body);
    if (authorizationId) {
      const author = await prisma.author.findUnique({ where: { asaasPixAutoAuthorizationId: authorizationId } });
      if (author && author.planoPendente) {
        await prisma.author.update({
          where: { id: author.id },
          data: {
            plano: author.planoPendente,
            asaasPixAutoStatus: "active",
            planoPendente: null,
            ...agradecimentoGrupoDataNaAtivacao(author.planoPendente),
          },
        });
      } else if (!author) {
        // Cadastro novo: a conta só é criada agora, com o pagamento já confirmado.
        const pendente = await prisma.pendingSignup.findUnique({ where: { asaasPixAutoAuthorizationId: authorizationId } });
        if (pendente) {
          const emailEmUso = await prisma.author.findUnique({ where: { email: pendente.email } });
          if (emailEmUso) {
            console.error(`[asaas] PendingSignup ${pendente.id} não pôde virar conta: e-mail ${pendente.email} já está em uso.`);
            await registrarAvisoAdmin({
              tipo: "cadastro-nao-concluido",
              titulo: "Pix Automático ativado, mas a conta não foi criada",
              detalhe: `${pendente.nome} (${pendente.email}) ativou o Pix Automático do plano ${pendente.planoNome}, mas o e-mail já pertence a outra conta, então o cadastro não virou conta. Confira se a pessoa já tem conta e libere o plano pelo admin.`,
              chave: `pendente:${pendente.id}`,
              email: true,
            });
          } else {
            const novoAuthor = await prisma.author.create({
              data: {
                nome: pendente.nome,
                email: pendente.email,
                senhaHash: pendente.senhaHash,
                generos: pendente.generos,
                cidade: pendente.cidade,
                bio: pendente.bio,
                anoEntrada: new Date().getFullYear(),
                plano: pendente.planoNome,
                planoCiclo: pendente.ciclo,
                planoValorCentavos: pendente.valorCentavos,
                planoIniciadoEm: new Date(),
                cpf: pendente.cpf,
                asaasPixCustomerId: pendente.asaasPixCustomerId,
                asaasPixAutoAuthorizationId: pendente.asaasPixAutoAuthorizationId,
                asaasPixAutoStatus: "active",
                ...agradecimentoGrupoDataNaAtivacao(pendente.planoNome),
              },
            });
            await sendWelcomeEmail(novoAuthor.email, novoAuthor.nome).catch((err) =>
              console.error("[email] Falha ao enviar e-mail de boas-vindas:", err)
            );
            await prisma.pendingSignup.delete({ where: { id: pendente.id } });
          }
        }
      }
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (evento in EVENTOS_PIX_AUTO_ENCERRADO) {
    const authorizationId = extrairIdAutorizacaoPix(body);
    if (authorizationId) {
      const author = await prisma.author.findUnique({ where: { asaasPixAutoAuthorizationId: authorizationId } });
      if (author) {
        await prisma.author.update({
          where: { id: author.id },
          data: { plano: "Iniciante", asaasPixAutoStatus: EVENTOS_PIX_AUTO_ENCERRADO[evento], planoPendente: null },
        });
      } else {
        // Autorização de um cadastro que nunca chegou a virar conta — só limpa o pendente, se houver.
        await prisma.pendingSignup.deleteMany({ where: { asaasPixAutoAuthorizationId: authorizationId } });
      }
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (evento === "SUBSCRIPTION_CREATED") {
    // A assinatura via Checkout só é criada na Asaas depois que a pessoa termina o
    // pagamento — aqui a gente vincula o id real dela ao Author/PendingSignup que estava
    // aguardando, usando o externalReference que mandamos ao criar o checkout. Os
    // eventos de pagamento (abaixo) continuam cuidando de ativar o plano/promover a conta.
    const subscription = (body as { subscription?: { id?: string; externalReference?: string | null } }).subscription;
    const subscriptionId = subscription?.id;
    const externalReference = subscription?.externalReference;
    if (subscriptionId && externalReference) {
      const author = await prisma.author.findUnique({ where: { asaasCheckoutReference: externalReference } });
      if (author) {
        await prisma.author.update({
          where: { id: author.id },
          data: { asaasSubscriptionId: subscriptionId, asaasSubscriptionStatus: "pending", asaasCheckoutReference: null },
        });
      } else {
        const pendente = await prisma.pendingSignup.findUnique({ where: { asaasCheckoutReference: externalReference } });
        if (pendente) {
          await prisma.pendingSignup.update({
            where: { id: pendente.id },
            data: { asaasSubscriptionId: subscriptionId },
          });
        }
      }
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const paymentId = body.payment?.id || "";

  if (evento === "PAYMENT_CREATED" && paymentId) {
    const cobranca = await buscarCobranca(paymentId);
    if (cobranca?.subscription) {
      const author = await prisma.author.findUnique({ where: { asaasSubscriptionId: cobranca.subscription } });
      if (author) {
        await sendNovaCobrancaAssinaturaEmail(author.email, {
          planoNome: author.planoPendente ?? author.plano,
          valorCentavos: cobranca.valueCentavos,
          invoiceUrl: cobranca.invoiceUrl,
          dueDate: formatarDataVencimento(cobranca.dueDate),
        }).catch((err) => console.error(`[asaas] Falha ao enviar e-mail de nova cobrança para ${author.email}:`, err));
      }
    }
    // Cobrança do Pix Automático (sem cobranca.subscription, identificada por customer) é debitada
    // sozinha — não faz sentido mandar e-mail pedindo pra pagar um link.
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (evento === "PAYMENT_OVERDUE" && paymentId) {
    const cobranca = await buscarCobranca(paymentId);
    // Cobrança de contrato da Bienal vencida não tem relação com plano de autor: sem isso, o
    // customer dela poderia casar com o Pix Automático de um autor e rebaixar o plano dele.
    if (await prisma.contratoBienal.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Idem para o contrato da Bienal de Sergipe.
    if (await prisma.contratoSergipe.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Idem para o contrato da Bienal do Ceará (inclusive as parcelas do cartão em 2x).
    if (await prisma.contratoCeara.findFirst({ where: { OR: [{ asaasPaymentId: paymentId }, ...(cobranca?.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Idem para o contrato da Bienal de Pernambuco (inclusive as parcelas do cartão em 2x).
    if (await prisma.contratoPernambuco.findFirst({ where: { OR: [{ asaasPaymentId: paymentId }, ...(cobranca?.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Mesma proteção para kits da Bienal (checkout /checkout/kit): o customer da Asaas é o do CPF
    // de quem comprou, que pode ser um autor com Pix Automático.
    if (await prisma.pedidoKit.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // E para a taxa de inscrição do prêmio literário (cartão pela plataforma): nada a ver com plano de autor.
    if (await prisma.inscricaoPremio.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // E para a taxa do Prêmio de Literatura Nacional Independente.
    if (await prisma.inscricaoPremioNacional.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // E para o pedido de impressão de livro pago pelo site.
    if (await prisma.pedidoImpressao.findFirst({ where: { OR: [{ asaasPaymentId: paymentId }, ...(cobranca?.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] }, select: { id: true } })) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Parcela futura de uma compra parcelada atrasar não revoga acesso — a cobrança já foi
    // "vendida" por inteiro, é assunto entre o autor, o banco e a Asaas, não motivo pra
    // derrubar o autor pro Iniciante (diferente de uma assinatura recorrente de verdade).
    if (cobranca?.installment) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Idem para o plano de pagamento único (Premium Nacional) pago no Pix ou cartão 1x: cobrança vencida
    // sem pagar não derruba ninguém (o plano só é ativado quando o pagamento chega).
    if (!cobranca?.subscription && (await prisma.author.findUnique({ where: { asaasParceladoInstallmentId: paymentId }, select: { id: true } }))) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    const viaAssinaturaLink = Boolean(cobranca?.subscription);
    let author = viaAssinaturaLink
      ? await prisma.author.findUnique({ where: { asaasSubscriptionId: cobranca!.subscription! } })
      : cobranca?.customer
        ? await prisma.author.findFirst({ where: { asaasPixCustomerId: cobranca.customer, asaasPixAutoStatus: "active" } })
        : null;
    // Mesmo caso do SUBSCRIPTION_CREATED perdido — se ainda não achou por asaasSubscriptionId,
    // tenta pelo asaasCustomerId (gravado sem depender de webhook) antes de desistir.
    if (!author && viaAssinaturaLink && cobranca?.customer) {
      author = await prisma.author.findFirst({
        where: { asaasCustomerId: cobranca.customer, asaasCheckoutReference: { not: null } },
      });
    }
    // Mensalidade atrasada do Pix Automático: a cobrança vem com "subscription" da Asaas, mas o
    // autor de Pix não tem asaasSubscriptionId, então as buscas acima não achavam ninguém e ele
    // continuava com o plano pago sem pagar. Cai pro customer do Pix, só em autor ativo e sem
    // assinatura de cartão. Esse caso é tratado como Pix Automático (não vira "assinatura via link").
    let viaPixAutomatico = false;
    if (!author && viaAssinaturaLink && cobranca?.customer) {
      author = await prisma.author.findFirst({
        where: { asaasPixCustomerId: cobranca.customer, asaasPixAutoStatus: "active", asaasSubscriptionId: null },
      });
      viaPixAutomatico = author !== null;
    }
    const viaLinkDeAssinatura = viaAssinaturaLink && !viaPixAutomatico;
    if (author && author.plano !== "Iniciante") {
      await prisma.author.update({
        where: { id: author.id },
        data: {
          planoPendente: author.planoPendente ?? author.plano,
          plano: "Iniciante",
          // A assinatura via link avulso passa a "overdue"; o Pix Automático mantém o status da
          // autorização como está — só essa cobrança do ciclo que falhou, a autorização continua ativa.
          asaasSubscriptionStatus: viaLinkDeAssinatura ? "overdue" : author.asaasSubscriptionStatus,
          // Se achou pelo caminho alternativo (asaasCustomerId), aproveita e já linka o
          // asaasSubscriptionId de verdade, sem precisar esperar outro evento.
          asaasSubscriptionId: viaLinkDeAssinatura && !author.asaasSubscriptionId ? cobranca!.subscription : author.asaasSubscriptionId,
          asaasCheckoutReference: viaLinkDeAssinatura && !author.asaasSubscriptionId ? null : author.asaasCheckoutReference,
        },
      });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (EVENTOS_ESTORNO.has(evento) && paymentId) {
    // Kit da Bienal estornado/contestado: o pedido deixa de constar como pago (a equipe acerta o resto).
    const cobrancaEstornada = await buscarCobranca(paymentId);
    // Taxa de inscrição do prêmio estornada/contestada: a inscrição deixa de constar como paga.
    const inscricaoEstornada = await prisma.inscricaoPremio.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } });
    if (inscricaoEstornada) {
      await marcarInscricaoPremioEstornada(inscricaoEstornada.id, evento);
      return NextResponse.json({ received: true }, { status: 200 });
    }
    const inscricaoNacionalEstornada = await prisma.inscricaoPremioNacional.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } });
    if (inscricaoNacionalEstornada) {
      await marcarInscricaoPremioNacionalEstornada(inscricaoNacionalEstornada.id, evento);
      return NextResponse.json({ received: true }, { status: 200 });
    }
    const pedidoImpressaoEstornado = await prisma.pedidoImpressao.findFirst({ where: { OR: [{ asaasPaymentId: paymentId }, ...(cobrancaEstornada?.installment ? [{ asaasInstallmentId: cobrancaEstornada.installment }] : [])] }, select: { id: true } });
    if (pedidoImpressaoEstornado) {
      await marcarPedidoImpressaoEstornado(pedidoImpressaoEstornado.id, paymentId, evento);
      return NextResponse.json({ received: true }, { status: 200 });
    }
    if (await cancelarRepasseSergipeEstornado(paymentId, evento)) return NextResponse.json({ received: true }, { status: 200 });
    if (await cancelarRepassePernambucoEstornado(paymentId, evento)) return NextResponse.json({ received: true }, { status: 200 });
    if (await cancelarRepasseCearaEstornado(paymentId, evento)) return NextResponse.json({ received: true }, { status: 200 });
    const kitEstornado = await prisma.pedidoKit.findFirst({
      where: { OR: [{ asaasPaymentId: paymentId }, ...(cobrancaEstornada?.installment ? [{ asaasInstallmentId: cobrancaEstornada.installment }] : [])] },
      select: { id: true, numero: true },
    });
    if (kitEstornado) {
      await prisma.pedidoKit.update({ where: { id: kitEstornado.id }, data: { status: "cancelado" } });
      // Repasse que ainda não saiu é cancelado; o que já saiu não volta sozinho e fica com aviso para o admin.
      await prisma.pedidoKitPagamento.updateMany({ where: { asaasPaymentId: paymentId, repasseStatus: { in: ["pendente", "erro"] } }, data: { repasseStatus: "cancelado" } });
      await prisma.pedidoKitPagamento.updateMany({
        where: { asaasPaymentId: paymentId, repasseStatus: "transferido" },
        data: { repasseErro: `Pagamento estornado/contestado depois do repasse (${evento}). Conferir e cobrar do parceiro.` },
      });
      console.error(`[asaas] Kit da Bienal (pedido ${kitEstornado.numero}) ${evento}: marcado como cancelado. Conferir com o cliente.`);
      return NextResponse.json({ received: true }, { status: 200 });
    }
    // Só pedidos da loja são tratados aqui (assinaturas e contratos têm o seu próprio fluxo).
    const rowsEstornadas = await prisma.order.findMany({ where: { asaasPaymentId: paymentId } });
    if (rowsEstornadas.length > 0) {
      await revogarEbooksDoPedido(rowsEstornadas, evento === "PAYMENT_REFUNDED" ? "Pagamento estornado" : "Pagamento contestado (chargeback)");
      await prisma.order.updateMany({ where: { asaasPaymentId: paymentId, status: { not: "Cancelado" } }, data: { status: "Cancelado" } });
      // Repasse que já tinha saído não volta sozinho: deixa um aviso visível para o admin acertar.
      const jaRepassadas = rowsEstornadas.filter((r) => r.repasseStatus === "transferido");
      for (const r of jaRepassadas) {
        await prisma.order.update({ where: { id: r.id }, data: { repasseErro: `Pagamento estornado/contestado depois do repasse (${evento}). Conferir e cobrar do autor se necessário.` } });
      }
      console.error(`[asaas] Pedido ${paymentId} ${evento}: ${rowsEstornadas.length} linha(s) canceladas, ${jaRepassadas.length} já repassada(s).`);
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (!EVENTOS_PAGO.has(evento) || !paymentId) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const cobranca = await buscarCobranca(paymentId);
  if (!cobranca) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Pagamento de contrato da Bienal (cobrança criada em /contrato-bienal): identificado pelo id
  // da cobrança, antes de qualquer lógica de autores. Sem isso, o customer dela poderia casar
  // com o Pix Automático de um autor logo abaixo e ser tratado como mensalidade de plano.
  const contratoBienal = await prisma.contratoBienal.findFirst({
    where: { OR: [{ asaasPaymentId: cobranca.id }, ...(cobranca.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] },
    select: { id: true },
  });
  if (contratoBienal) {
    await marcarContratoPago(contratoBienal.id, cobranca.netValueCentavos);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Contrato da Bienal de Sergipe (/contrato-bienal-sergipe): pela cobrança ou, no cartão em 2x, pelo id do
  // parcelamento (as duas parcelas apontam para o mesmo contrato; só a primeira marca como pago).
  const contratoSergipe = await prisma.contratoSergipe.findFirst({
    where: { OR: [{ asaasPaymentId: cobranca.id }, ...(cobranca.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] },
    select: { id: true },
  });
  if (contratoSergipe) {
    await marcarContratoSergipePago(contratoSergipe.id, cobranca.netValueCentavos);
    // Fatia do parceiro (90%) de cada pagamento (à vista ou parcela): sai por Pix quando o saldo estiver disponível.
    await registrarPagamentoSergipe(contratoSergipe.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Contrato da Bienal de Pernambuco (/contrato-bienal-pernambuco): mesmo desenho do de Sergipe (cobrança ou parcelamento).
  const contratoPernambuco = await prisma.contratoPernambuco.findFirst({
    where: { OR: [{ asaasPaymentId: cobranca.id }, ...(cobranca.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] },
    select: { id: true },
  });
  if (contratoPernambuco) {
    await marcarContratoPernambucoPago(contratoPernambuco.id, cobranca.netValueCentavos);
    // Fatia do parceiro (90%) de cada pagamento (à vista ou parcela): sai por Pix quando o saldo estiver disponível.
    await registrarPagamentoPernambuco(contratoPernambuco.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Contrato da Bienal do Ceará (/contrato-bienal-ceara): mesmo desenho do de Sergipe (cobrança ou parcelamento).
  const contratoCeara = await prisma.contratoCeara.findFirst({
    where: { OR: [{ asaasPaymentId: cobranca.id }, ...(cobranca.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] },
    select: { id: true },
  });
  if (contratoCeara) {
    await marcarContratoCearaPago(contratoCeara.id, cobranca.netValueCentavos);
    // Fatia do parceiro (90%) de cada pagamento (à vista ou parcela): sai por Pix quando o saldo estiver disponível.
    await registrarPagamentoCeara(contratoCeara.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Kit da Bienal (checkout /checkout/kit): identificado pelo id da cobrança ou pelo id do
  // parcelamento, também antes da lógica de autores (mesmo motivo do contrato acima).
  const pedidoKit = await prisma.pedidoKit.findFirst({
    where: { OR: [{ asaasPaymentId: cobranca.id }, ...(cobranca.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] },
    select: { id: true },
  });
  if (pedidoKit) {
    await marcarPedidoKitPago(pedidoKit.id, cobranca.netValueCentavos);
    // Fatia do parceiro (90%): o repasse sai pelo cron quando o saldo estiver disponível na Asaas.
    await registrarPagamentoKit(pedidoKit.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Taxa de inscrição do prêmio literário (cartão pela plataforma): identificada pelo id da cobrança, antes da lógica
  // de autores (mesmo motivo do contrato e do kit acima). Marca como paga, avisa a organização e libera o repasse.
  const inscricaoPremio = await prisma.inscricaoPremio.findUnique({ where: { asaasPaymentId: cobranca.id }, select: { id: true } });
  if (inscricaoPremio) {
    await registrarPagamentoPremio(inscricaoPremio.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Taxa de inscrição do Prêmio de Literatura Nacional Independente: mesmo tratamento, em tabela própria.
  const inscricaoPremioNacional = await prisma.inscricaoPremioNacional.findUnique({ where: { asaasPaymentId: cobranca.id }, select: { id: true } });
  if (inscricaoPremioNacional) {
    await registrarPagamentoPremioNacional(inscricaoPremioNacional.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Pedido de impressão de livro: marca como pago (só então aparece para a equipe), avisa a equipe e libera o repasse de 50%.
  const pedidoImpressao = await prisma.pedidoImpressao.findFirst({ where: { OR: [{ asaasPaymentId: cobranca.id }, ...(cobranca.installment ? [{ asaasInstallmentId: cobranca.installment }] : [])] }, select: { id: true } });
  if (pedidoImpressao) {
    await registrarPagamentoImpressao(pedidoImpressao.id, cobranca, evento);
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Plano de pagamento único (Premium Nacional) pago no Pix ou no cartão em 1x: não há parcelamento nem
  // assinatura, então a compra é ligada pelo código da própria cobrança (gravado em asaasParceladoInstallmentId).
  const chaveCobrancaUnica = cobranca.installment ?? cobranca.id;
  const semAssinaturaNemParcelamento = !cobranca.subscription && !cobranca.installment;
  const autorCobrancaUnica = semAssinaturaNemParcelamento
    ? await prisma.author.findUnique({ where: { asaasParceladoInstallmentId: chaveCobrancaUnica } })
    : null;
  const pendenteCobrancaUnica = semAssinaturaNemParcelamento
    ? await prisma.pendingSignup.findUnique({ where: { asaasParceladoInstallmentId: chaveCobrancaUnica } })
    : null;

  let authorAssinatura = autorCobrancaUnica ?? (cobranca.subscription
    ? await prisma.author.findUnique({ where: { asaasSubscriptionId: cobranca.subscription } })
    : cobranca.installment
      ? await prisma.author.findUnique({ where: { asaasParceladoInstallmentId: cobranca.installment } })
      : cobranca.customer
        ? await prisma.author.findFirst({ where: { asaasPixCustomerId: cobranca.customer, asaasPixAutoStatus: "active" } })
        : null);

  // As mensalidades seguintes do Pix Automático chegam da Asaas com o campo "subscription"
  // preenchido (a cobrança nasce de uma assinatura interna dela), mas o autor de Pix não tem
  // asaasSubscriptionId: só a 1ª cobrança (o QR Code imediato) chega sem esse campo. Sem este
  // fallback, a busca acima só olhava a assinatura, não achava ninguém e a mensalidade passava
  // em silêncio, sem entrar na receita. Cai pro customer do Pix, só em autor sem assinatura de
  // cartão pra não confundir com uma cobrança de cartão ainda não vinculada.
  if (!authorAssinatura && cobranca.subscription && cobranca.customer) {
    authorAssinatura = await prisma.author.findFirst({
      where: { asaasPixCustomerId: cobranca.customer, asaasPixAutoStatus: "active", asaasSubscriptionId: null },
    });
  }

  // O formato do payload do evento de ativação do Pix Automático não é documentado pela
  // Asaas — se ele se perder ou não bater com extrairIdAutorizacaoPix, o autor fica com
  // asaasPixAutoStatus "pending" pra sempre, mesmo pagando certinho. Um pagamento
  // RECEIVED/CONFIRMED de verdade pra esse customer já é prova de que a autorização foi
  // aprovada — autocorrige o status aqui em vez de deixar a cobrança cair como "sem
  // registro" na conferência manual de receita.
  if (!authorAssinatura && !cobranca.subscription && cobranca.customer) {
    const authorPendenteAtivacao = await prisma.author.findFirst({
      where: { asaasPixCustomerId: cobranca.customer, asaasPixAutoAuthorizationId: { not: null } },
    });
    if (authorPendenteAtivacao && authorPendenteAtivacao.asaasPixAutoStatus !== "active") {
      authorAssinatura = await prisma.author.update({
        where: { id: authorPendenteAtivacao.id },
        data: { asaasPixAutoStatus: "active" },
      });
    }
  }

  // Mesmo problema, só que pro upgrade de plano via cartão (checkout hospedado): o evento
  // SUBSCRIPTION_CREATED (que grava o asaasSubscriptionId aqui) pode não chegar ou falhar,
  // deixando o autor com asaasCheckoutReference preso pra sempre mesmo pagando certinho. O
  // asaasCustomerId é gravado direto na hora de criar o checkout, sem depender de nenhum
  // webhook — autocorrige aqui em vez de deixar o upgrade sem efeito.
  if (!authorAssinatura && cobranca.subscription && cobranca.customer) {
    const authorPendenteLink = await prisma.author.findFirst({
      where: { asaasCustomerId: cobranca.customer, asaasCheckoutReference: { not: null } },
    });
    if (authorPendenteLink) {
      authorAssinatura = await prisma.author.update({
        where: { id: authorPendenteLink.id },
        data: { asaasSubscriptionId: cobranca.subscription, asaasCheckoutReference: null },
      });
    }
  }

  if (authorAssinatura) {
    const jaRegistrado = await prisma.subscriptionPayment.findUnique({ where: { asaasPaymentId: paymentId } });
    if (!jaRegistrado) {
      await prisma.subscriptionPayment.create({
        data: {
          authorId: authorAssinatura.id,
          plano: authorAssinatura.planoPendente ?? authorAssinatura.plano,
          valorCentavos: cobranca.valueCentavos,
          valorLiquidoCentavos: cobranca.netValueCentavos,
          asaasPaymentId: paymentId,
          // Pix cai direto em RECEIVED (disponível na hora); cartão passa por CONFIRMED
          // primeiro e só fica disponível bem depois (D+32) — marcado abaixo quando chegar.
          disponivelEm: evento === "PAYMENT_RECEIVED" ? new Date() : null,
          ...repasseParceiroDataNaCriacao(authorAssinatura.planoPendente ?? authorAssinatura.plano, cobranca.valueCentavos),
        },
      });
    } else if (evento === "PAYMENT_RECEIVED" && !jaRegistrado.disponivelEm) {
      await prisma.subscriptionPayment.update({
        where: { id: jaRegistrado.id },
        data: { disponivelEm: new Date(), valorLiquidoCentavos: cobranca.netValueCentavos ?? jaRegistrado.valorLiquidoCentavos },
      });
    }
    if (authorAssinatura.planoPendente) {
      await prisma.author.update({
        where: { id: authorAssinatura.id },
        data: {
          plano: authorAssinatura.planoPendente,
          planoPendente: null,
          // Só marca assinatura de cartão ativa quando o autor tem mesmo o código dela: a mensalidade do
          // Pix Automático também vem com "subscription", mas o autor de Pix não tem asaasSubscriptionId.
          asaasSubscriptionStatus: cobranca.subscription && authorAssinatura.asaasSubscriptionId ? "active" : authorAssinatura.asaasSubscriptionStatus,
          // Só a 1ª parcela chega aqui com planoPendente ainda setado (a ativação já limpa
          // esse campo) — é o momento certo de gravar até quando o acesso vale.
          ...(authorAssinatura.asaasParceladoInstallmentId
            ? { planoParceladoAte: calcularPlanoParceladoAte(authorAssinatura.planoCiclo) }
            : {}),
          ...agradecimentoGrupoDataNaAtivacao(authorAssinatura.planoPendente),
        },
      });
    } else if (cobranca.subscription && authorAssinatura.asaasSubscriptionId && authorAssinatura.asaasSubscriptionStatus !== "active") {
      await prisma.author.update({ where: { id: authorAssinatura.id }, data: { asaasSubscriptionStatus: "active" } });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (cobranca.subscription) {
    // Cadastro novo pago via checkout hospedado da Asaas: a conta só é criada agora,
    // com o pagamento já confirmado.
    let pendente = await prisma.pendingSignup.findUnique({ where: { asaasSubscriptionId: cobranca.subscription } });
    // O evento SUBSCRIPTION_CREATED (que grava o asaasSubscriptionId aqui) pode não chegar
    // ou falhar — mesmo problema já visto com a ativação do Pix Automático. O
    // asaasCustomerId é gravado direto na hora do checkout, sem depender de webhook
    // nenhum: um pagamento CONFIRMED/RECEIVED de verdade pra esse customer já é prova de
    // que a assinatura é dele — autocorrige aqui em vez de deixar o cadastro pendente
    // travado pra sempre.
    if (!pendente && cobranca.customer) {
      const pendenteViaCustomer = await prisma.pendingSignup.findFirst({ where: { asaasCustomerId: cobranca.customer } });
      if (pendenteViaCustomer) {
        pendente = await prisma.pendingSignup.update({
          where: { id: pendenteViaCustomer.id },
          data: { asaasSubscriptionId: cobranca.subscription },
        });
      }
    }
    if (pendente) {
      const emailEmUso = await prisma.author.findUnique({ where: { email: pendente.email } });
      if (emailEmUso) {
        console.error(`[asaas] PendingSignup ${pendente.id} não pôde virar conta: e-mail ${pendente.email} já está em uso.`);
        await registrarAvisoAdmin({
          tipo: "cadastro-nao-concluido",
          titulo: "Pagamento recebido, mas a conta não foi criada",
          detalhe: `O pagamento ${paymentId} (${brlAviso(cobranca.valueCentavos)}) de ${pendente.nome} (${pendente.email}) foi recebido para o plano ${pendente.planoNome}, mas o e-mail já pertence a outra conta, então o cadastro não virou conta. Confira se a pessoa já tem conta e libere o plano pelo admin.`,
          chave: `pendente:${pendente.id}`,
          email: true,
        });
      } else {
        const novoAuthor = await prisma.author.create({
          data: {
            nome: pendente.nome,
            email: pendente.email,
            senhaHash: pendente.senhaHash,
            generos: pendente.generos,
            cidade: pendente.cidade,
            bio: pendente.bio,
            anoEntrada: new Date().getFullYear(),
            plano: pendente.planoNome,
            planoCiclo: pendente.ciclo,
            planoValorCentavos: pendente.valorCentavos,
            planoIniciadoEm: new Date(),
            cpf: pendente.cpf,
            asaasSubscriptionId: pendente.asaasSubscriptionId,
            asaasSubscriptionStatus: "active",
            ...agradecimentoGrupoDataNaAtivacao(pendente.planoNome),
          },
        });
        await prisma.subscriptionPayment.create({
          data: {
            authorId: novoAuthor.id,
            plano: novoAuthor.plano,
            valorCentavos: cobranca.valueCentavos,
            valorLiquidoCentavos: cobranca.netValueCentavos,
            asaasPaymentId: paymentId,
            disponivelEm: evento === "PAYMENT_RECEIVED" ? new Date() : null,
            ...repasseParceiroDataNaCriacao(novoAuthor.plano, cobranca.valueCentavos),
          },
        });
        await sendWelcomeEmail(novoAuthor.email, novoAuthor.nome).catch((err) =>
          console.error("[email] Falha ao enviar e-mail de boas-vindas:", err)
        );
        await prisma.pendingSignup.delete({ where: { id: pendente.id } });
      }
      return NextResponse.json({ received: true }, { status: 200 });
    }
  } else if (cobranca.installment || pendenteCobrancaUnica) {
    // Cadastro novo pago parcelado no cartão: diferente do checkout hospedado, o pagamento
    // já foi criado (com asaasParceladoInstallmentId gravado) antes de a pessoa ser
    // redirecionada — sem depender de nenhum evento pra vincular, não precisa de
    // autocorreção por customer como os outros dois casos.
    const pendente = pendenteCobrancaUnica ?? (await prisma.pendingSignup.findUnique({ where: { asaasParceladoInstallmentId: chaveCobrancaUnica } }));
    if (pendente) {
      const emailEmUso = await prisma.author.findUnique({ where: { email: pendente.email } });
      if (emailEmUso) {
        console.error(`[asaas] PendingSignup ${pendente.id} não pôde virar conta: e-mail ${pendente.email} já está em uso.`);
        await registrarAvisoAdmin({
          tipo: "cadastro-nao-concluido",
          titulo: "Pagamento recebido, mas a conta não foi criada",
          detalhe: `O pagamento ${paymentId} (${brlAviso(cobranca.valueCentavos)}) de ${pendente.nome} (${pendente.email}) foi recebido para o plano ${pendente.planoNome}, mas o e-mail já pertence a outra conta, então o cadastro não virou conta. Confira se a pessoa já tem conta e libere o plano pelo admin.`,
          chave: `pendente:${pendente.id}`,
          email: true,
        });
      } else {
        const novoAuthor = await prisma.author.create({
          data: {
            nome: pendente.nome,
            email: pendente.email,
            senhaHash: pendente.senhaHash,
            generos: pendente.generos,
            cidade: pendente.cidade,
            bio: pendente.bio,
            anoEntrada: new Date().getFullYear(),
            plano: pendente.planoNome,
            planoCiclo: pendente.ciclo,
            planoValorCentavos: pendente.valorCentavos,
            planoIniciadoEm: new Date(),
            cpf: pendente.cpf,
            asaasCustomerId: pendente.asaasCustomerId,
            asaasParceladoInstallmentId: pendente.asaasParceladoInstallmentId,
            planoParceladoAte: calcularPlanoParceladoAte(pendente.ciclo),
            ...agradecimentoGrupoDataNaAtivacao(pendente.planoNome),
          },
        });
        await prisma.subscriptionPayment.create({
          data: {
            authorId: novoAuthor.id,
            plano: novoAuthor.plano,
            valorCentavos: cobranca.valueCentavos,
            valorLiquidoCentavos: cobranca.netValueCentavos,
            asaasPaymentId: paymentId,
            disponivelEm: evento === "PAYMENT_RECEIVED" ? new Date() : null,
            ...repasseParceiroDataNaCriacao(novoAuthor.plano, cobranca.valueCentavos),
          },
        });
        await sendWelcomeEmail(novoAuthor.email, novoAuthor.nome).catch((err) =>
          console.error("[email] Falha ao enviar e-mail de boas-vindas:", err)
        );
        await prisma.pendingSignup.delete({ where: { id: pendente.id } });
      }
      return NextResponse.json({ received: true }, { status: 200 });
    }
  } else if (cobranca.customer) {
    // Mesmo caso acima, só que pro Pix Automático: se o evento de ativação nunca marcou a
    // autorização como ativa, mas já existe um pagamento de verdade recebido pra esse
    // customer, promove o cadastro pendente mesmo assim.
    const pendente = await prisma.pendingSignup.findFirst({ where: { asaasPixCustomerId: cobranca.customer } });
    if (pendente) {
      const emailEmUso = await prisma.author.findUnique({ where: { email: pendente.email } });
      if (emailEmUso) {
        console.error(`[asaas] PendingSignup ${pendente.id} não pôde virar conta: e-mail ${pendente.email} já está em uso.`);
        await registrarAvisoAdmin({
          tipo: "cadastro-nao-concluido",
          titulo: "Pagamento recebido, mas a conta não foi criada",
          detalhe: `O pagamento ${paymentId} (${brlAviso(cobranca.valueCentavos)}) de ${pendente.nome} (${pendente.email}) foi recebido para o plano ${pendente.planoNome}, mas o e-mail já pertence a outra conta, então o cadastro não virou conta. Confira se a pessoa já tem conta e libere o plano pelo admin.`,
          chave: `pendente:${pendente.id}`,
          email: true,
        });
      } else {
        const novoAuthor = await prisma.author.create({
          data: {
            nome: pendente.nome,
            email: pendente.email,
            senhaHash: pendente.senhaHash,
            generos: pendente.generos,
            cidade: pendente.cidade,
            bio: pendente.bio,
            anoEntrada: new Date().getFullYear(),
            plano: pendente.planoNome,
            planoCiclo: pendente.ciclo,
            planoValorCentavos: pendente.valorCentavos,
            planoIniciadoEm: new Date(),
            cpf: pendente.cpf,
            asaasPixCustomerId: pendente.asaasPixCustomerId,
            asaasPixAutoAuthorizationId: pendente.asaasPixAutoAuthorizationId,
            asaasPixAutoStatus: "active",
            ...agradecimentoGrupoDataNaAtivacao(pendente.planoNome),
          },
        });
        await prisma.subscriptionPayment.create({
          data: {
            authorId: novoAuthor.id,
            plano: novoAuthor.plano,
            valorCentavos: cobranca.valueCentavos,
            valorLiquidoCentavos: cobranca.netValueCentavos,
            asaasPaymentId: paymentId,
            disponivelEm: evento === "PAYMENT_RECEIVED" ? new Date() : null,
            ...repasseParceiroDataNaCriacao(novoAuthor.plano, cobranca.valueCentavos),
          },
        });
        await sendWelcomeEmail(novoAuthor.email, novoAuthor.nome).catch((err) =>
          console.error("[email] Falha ao enviar e-mail de boas-vindas:", err)
        );
        await prisma.pendingSignup.delete({ where: { id: pendente.id } });
      }
      return NextResponse.json({ received: true }, { status: 200 });
    }
  }

  const rows = await prisma.order.findMany({ where: { asaasPaymentId: paymentId } });
  if (rows.length === 0) {
    // Pagamento confirmado que não casou com nenhum autor, cadastro pendente, contrato nem
    // pedido: antes passava em silêncio e só aparecia na conferência manual de receita. O log
    // deixa rastro no servidor pra descobrir por que não casou (e dá pra registrar pelo painel).
    console.error(
      `[asaas] Pagamento ${paymentId} (${evento}, ${cobranca.status}) sem registro correspondente: customer=${cobranca.customer ?? "-"} subscription=${cobranca.subscription ?? "-"} valor=${cobranca.valueCentavos}`
    );
    await registrarAvisoAdmin({
      tipo: "pagamento-sem-registro",
      titulo: "Pagamento recebido na Asaas sem registro no site",
      detalhe: `Pagamento ${paymentId} (${evento}, ${cobranca.status}) de ${brlAviso(cobranca.valueCentavos)} não encontrou conta, cadastro pendente, contrato nem pedido. Cliente na Asaas: ${cobranca.customer ?? "-"}; assinatura: ${cobranca.subscription ?? "-"}. Procure o cliente na Asaas (ficha do cliente) para saber quem é e, se for assinatura, registre o pagamento em Receita → conferência.`,
      chave: `pagamento:${paymentId}`,
      email: true,
    });
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const aindaNaoPago = rows.some((r) => r.status === "Aguardando pagamento");
  const aindaNaoDisponivel = evento === "PAYMENT_RECEIVED" && rows.some((r) => r.disponivelEm === null);

  if (!aindaNaoPago && !aindaNaoDisponivel) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (!aindaNaoPago) {
    // Já tinha sido confirmado antes (PAYMENT_CONFIRMED) — esse evento é só o RECEIVED
    // chegando depois (cartão de crédito: D+32). Só marca disponível, sem reenviar e-mails.
    await prisma.order.updateMany({ where: { asaasPaymentId: paymentId, disponivelEm: null }, data: { disponivelEm: new Date() } });
    // E-book: o saldo ficou disponível, então o repasse ao autor pode sair agora.
    await repassarEbooksDisponiveis({ asaasPaymentId: paymentId });
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const totalBrutoCobranca = rows.reduce((sum, r) => sum + r.valorCentavos + (r.freteCentavos ?? 0), 0);
  const proporcaoLiquida =
    totalBrutoCobranca > 0 && cobranca.netValueCentavos != null ? cobranca.netValueCentavos / totalBrutoCobranca : null;

  await Promise.all(
    rows.map((r) =>
      prisma.order.update({
        where: { id: r.id },
        data: {
          // E-book não tem envio: já nasce entregue (o acesso é liberado logo abaixo).
          status: ehEbook(r.formato) ? "Entregue" : "Pago",
          valorLiquidoCentavos:
            proporcaoLiquida != null ? Math.round((r.valorCentavos + (r.freteCentavos ?? 0)) * proporcaoLiquida) : null,
          disponivelEm: evento === "PAYMENT_RECEIVED" ? new Date() : null,
        },
      })
    )
  );

  const authorIds = [...new Set(rows.map((r) => r.authorId))];
  const authors = await prisma.author.findMany({ where: { id: { in: authorIds } } });
  const primeira = rows[0];
  // O endereço vem de uma linha de livro físico (as de e-book não guardam endereço).
  const fisica = rows.find((r) => !ehEbook(r.formato));
  const enderecoTexto = fisica
    ? `${fisica.compradorRua}, ${fisica.compradorNumero}${fisica.compradorComplemento ? ` - ${fisica.compradorComplemento}` : ""} - ${fisica.compradorBairro}, ${fisica.compradorCidade}/${fisica.compradorUf} - CEP ${fisica.compradorCep}`
    : null;

  const freteTotalCentavos = rows.reduce((sum, r) => sum + (r.freteCentavos ?? 0), 0);
  const totalCentavos = rows.reduce((sum, r) => sum + r.valorCentavos, 0) + freteTotalCentavos;

  // Libera os e-books primeiro: se o envio dos e-mails falhar, o leitor já tem o que comprou.
  await entregarEbooksDoPedido(await prisma.order.findMany({ where: { asaasPaymentId: paymentId } })).catch((err) =>
    console.error("[asaas] Falha ao liberar o acesso ao e-book:", err)
  );

  await Promise.all([
    sendOrderConfirmationEmail(primeira.compradorEmail ?? "", {
      itens: rows.map((r) => ({
        titulo: r.livro,
        autorNome: authors.find((a) => a.id === r.authorId)?.nome ?? "",
        quantidade: r.quantidade,
        precoCentavos: r.valorCentavos / r.quantidade,
        ebook: ehEbook(r.formato),
      })),
      freteCentavos: freteTotalCentavos,
      totalCentavos,
    }).catch((err) => console.error("[asaas] Falha ao enviar e-mail de confirmação ao comprador:", err)),
    ...authorIds.map((authorId) => {
      const author = authors.find((a) => a.id === authorId);
      if (!author) return Promise.resolve();
      const rowsAutor = rows.filter((r) => r.authorId === authorId);
      const rowFrete = rowsAutor.find((r) => r.freteCentavos != null);
      const temFisicoDoAutor = rowsAutor.some((r) => !ehEbook(r.formato));
      return sendNewSaleEmail(author.email, {
        comprador: primeira.comprador,
        compradorEmail: primeira.compradorEmail ?? "",
        compradorTelefone: primeira.compradorTelefone,
        endereco: temFisicoDoAutor ? enderecoTexto : null,
        itens: rowsAutor.map((r) => ({ titulo: r.livro, quantidade: r.quantidade, precoCentavos: r.valorCentavos / r.quantidade, ebook: ehEbook(r.formato) })),
        freteCentavos: rowFrete?.freteCentavos ?? null,
        freteServico: rowFrete?.freteServico ?? null,
      }).catch((err) => console.error(`[asaas] Falha ao enviar e-mail de nova venda para ${author.email}:`, err));
    }),
  ]);

  // Repasse do e-book: só sai se a Asaas já mostra o saldo disponível (Pix: na hora; cartão: D+32).
  if (rows.some((r) => ehEbook(r.formato))) {
    await repassarEbooksDisponiveis({ asaasPaymentId: paymentId });
  }

  return NextResponse.json({ received: true }, { status: 200 });
}

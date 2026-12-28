"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAuthor } from "@/lib/auth";
import { cancelarAssinaturaMp } from "@/lib/mercadoPago";
import { cancelarAutorizacaoPixAutomatico, cancelarAssinaturaAsaas } from "@/lib/asaas";
import { criarAssinaturaAsaasParaAutor, criarAssinaturaPixAutomatico, criarCobrancaParceladaParaAutor } from "@/lib/assinatura";
import { validarCpf } from "@/lib/cpf";
import { PLANOS_PAGOS, PLANOS_VENDIDOS, CICLO_MESES, valorPlanoPorMetodoCentavos, valorPlanoUnicoCentavos, parcelasDisponiveisPlano, ehPlanoPagamentoUnico, type PlanoPagoSlug, type CicloAssinatura } from "@/lib/plans";
import { checkRateLimit } from "@/lib/rateLimit";

export type AssinarState = { error?: string; pixQrCode?: { payload: string; image: string } } | undefined;

// Cancela qualquer método de cobrança recorrente ativo (Mercado Pago legado, Pix
// Automático, cartão recorrente via Asaas) e só marca como "cancelled" no nosso banco os
// que a cancelação na operadora realmente confirmou — antes disso ficava cancelado só do
// lado da operadora, e o registro local continuava mostrando "active" pra sempre, mesmo
// depois do autor trocar de plano.
export async function cancelarAssinaturaAtiva(author: {
  id: string;
  mpPreapprovalId: string | null;
  mpSubscriptionStatus: string | null;
  asaasPixAutoAuthorizationId: string | null;
  asaasPixAutoStatus: string | null;
  asaasSubscriptionId: string | null;
  asaasSubscriptionStatus: string | null;
}) {
  const atualizacoes: { mpSubscriptionStatus?: string; asaasPixAutoStatus?: string; asaasSubscriptionStatus?: string } = {};

  if (author.mpPreapprovalId && author.mpSubscriptionStatus === "authorized") {
    if (await cancelarAssinaturaMp(author.mpPreapprovalId)) {
      atualizacoes.mpSubscriptionStatus = "cancelled";
    }
  }
  if (author.asaasPixAutoAuthorizationId && author.asaasPixAutoStatus === "active") {
    if (await cancelarAutorizacaoPixAutomatico(author.asaasPixAutoAuthorizationId)) {
      atualizacoes.asaasPixAutoStatus = "cancelled";
    }
  }
  if (author.asaasSubscriptionId && author.asaasSubscriptionStatus === "active") {
    if (await cancelarAssinaturaAsaas(author.asaasSubscriptionId)) {
      atualizacoes.asaasSubscriptionStatus = "cancelled";
    }
  }

  if (Object.keys(atualizacoes).length > 0) {
    await prisma.author.update({ where: { id: author.id }, data: atualizacoes });
  }
}

export async function iniciarAssinatura(_prev: AssinarState, formData: FormData): Promise<AssinarState> {
  const author = await requireAuthor();

  const permitido = await checkRateLimit(`iniciar-assinatura:${author.id}`, 5, 15);
  if (!permitido) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }

  const planoSlug = formData.get("planoSlug") as PlanoPagoSlug;
  const unico = ehPlanoPagamentoUnico(planoSlug);
  // Plano de pagamento único vale por 12 meses: o ciclo é sempre o anual, o que vem do formulário não conta.
  const ciclo = unico ? "anual" : ((formData.get("ciclo") as CicloAssinatura) || "mensal");

  const plano = PLANOS_PAGOS[planoSlug];
  if (!plano || !CICLO_MESES[ciclo]) {
    return { error: "Plano ou ciclo inválido." };
  }
  // O Autor Premium (antigo) não é mais vendido: só continua para quem já assina.
  if (!PLANOS_VENDIDOS.includes(planoSlug)) {
    return { error: "Esse plano não está mais disponível. Escolha o Autor Premium Nacional." };
  }
  if (planoSlug === "premiumPlus" && ciclo !== "anual") {
    return { error: "O plano Premium+ está disponível apenas no ciclo anual." };
  }

  const cpf = ((formData.get("cpf") as string) || "").trim();
  if (!validarCpf(cpf)) {
    return { error: "CPF inválido." };
  }

  const metodoPagamentoBruto = formData.get("metodoPagamento") as string;
  const metodoPagamento = metodoPagamentoBruto === "pix" ? "pix" : metodoPagamentoBruto === "parcelado" ? "parcelado" : "cartao";
  // O valor é sempre calculado aqui, a partir da forma de pagamento: nada do que vem do navegador define preço.
  const valorCentavos = valorPlanoPorMetodoCentavos(planoSlug, ciclo, metodoPagamento);

  if (metodoPagamento === "parcelado" && ciclo === "mensal") {
    return { error: "O parcelamento no cartão está disponível apenas nos ciclos semestral e anual." };
  }

  const parcelasOpcoes = parcelasDisponiveisPlano(planoSlug, ciclo);
  const parcelasEscolhidas = Number(formData.get("parcelas"));
  const installmentCount = parcelasOpcoes.includes(parcelasEscolhidas) ? parcelasEscolhidas : parcelasOpcoes[parcelasOpcoes.length - 1];

  await cancelarAssinaturaAtiva(author);

  // Plano de pagamento único (Premium Nacional): Pix à vista ou cartão em 1x até 6x, sem renovação automática.
  if (unico) {
    let urlPagamento: string;
    try {
      urlPagamento = await criarCobrancaParceladaParaAutor({
        authorId: author.id,
        authorEmail: author.email,
        authorNome: author.nome,
        cpf,
        planoNome: plano.nome,
        ciclo,
        valorCentavos: valorPlanoUnicoCentavos(planoSlug, metodoPagamento, installmentCount),
        installmentCount: metodoPagamento === "parcelado" ? installmentCount : 1,
        formaUnica: metodoPagamento === "pix" ? "pix" : "cartao",
      });
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Não foi possível iniciar o pagamento. Tente novamente em instantes." };
    }
    redirect(urlPagamento);
  }

  if (metodoPagamento === "pix") {
    try {
      const { qrCodePayload, qrCodeImage } = await criarAssinaturaPixAutomatico({
        authorId: author.id,
        authorEmail: author.email,
        authorNome: author.nome,
        cpf,
        planoNome: plano.nome,
        ciclo,
        valorCentavos,
      });
      return { pixQrCode: { payload: qrCodePayload, image: qrCodeImage } };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Não foi possível iniciar a assinatura. Tente novamente em instantes." };
    }
  }

  if (metodoPagamento === "parcelado") {
    let checkoutUrlParcelado: string;
    try {
      checkoutUrlParcelado = await criarCobrancaParceladaParaAutor({
        authorId: author.id,
        authorEmail: author.email,
        authorNome: author.nome,
        cpf,
        planoNome: plano.nome,
        ciclo,
        valorCentavos,
        installmentCount,
      });
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Não foi possível iniciar o pagamento parcelado. Tente novamente em instantes." };
    }
    redirect(checkoutUrlParcelado);
  }

  const telefone = ((formData.get("telefone") as string) || "").trim();
  const cep = ((formData.get("cep") as string) || "").trim();
  const numero = ((formData.get("numero") as string) || "").trim();
  const complemento = ((formData.get("complemento") as string) || "").trim();
  if (!telefone || !cep || !numero) {
    return { error: "Preencha telefone, CEP e número pra pagar com cartão." };
  }

  let checkoutUrl: string;
  try {
    checkoutUrl = await criarAssinaturaAsaasParaAutor({
      authorId: author.id,
      authorEmail: author.email,
      authorNome: author.nome,
      cpf,
      planoNome: plano.nome,
      ciclo,
      valorCentavos,
      telefone,
      cep,
      numero,
      complemento,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Não foi possível iniciar a assinatura. Tente novamente em instantes." };
  }

  redirect(checkoutUrl);
}

export async function cancelarAssinatura() {
  const author = await requireAuthor();
  // Cancela o método recorrente ativo (se houver) e já marca "cancelled" no banco.
  await cancelarAssinaturaAtiva(author);

  await prisma.author.update({
    where: { id: author.id },
    data: {
      plano: "Iniciante",
      // Plano parcelado não tem nada pra cancelar na Asaas (não é assinatura recorrente —
      // as parcelas já vendidas continuam sendo cobradas no cartão independente disso); só
      // limpa o controle de validade local, que é o que dá acesso à plataforma.
      asaasParceladoInstallmentId: null,
      planoParceladoAte: null,
      planoParceladoLembreteEnviadoEm: null,
    },
  });
}

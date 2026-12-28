import "server-only";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { criarAssinatura } from "@/lib/mercadoPago";
import { criarOuBuscarCliente, criarAutorizacaoPixAutomatico, cancelarAutorizacaoPixAutomatico, criarCheckoutAssinaturaAsaas, cancelarAssinaturaAsaas, criarCobrancaParcelada, criarCobrancaPlanoUnico, type FrequenciaPixAutomatico, type CicloAssinaturaAsaas } from "@/lib/asaas";
import { CICLO_MESES, type PlanoPagoSlug, type CicloAssinatura } from "@/lib/plans";

const FREQUENCIA_POR_CICLO: Record<CicloAssinatura, FrequenciaPixAutomatico> = {
  mensal: "MONTHLY",
  semestral: "SEMIANNUALLY",
  anual: "ANNUALLY",
};

const CYCLE_POR_CICLO: Record<CicloAssinatura, CicloAssinaturaAsaas> = {
  mensal: "MONTHLY",
  semestral: "SEMIANNUALLY",
  anual: "YEARLY",
};

export async function criarAssinaturaMp(input: {
  authorId: string;
  authorEmail: string;
  planoSlug: PlanoPagoSlug;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
  backUrl: string;
}): Promise<string> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";

  const assinatura = await criarAssinatura({
    authorId: input.authorId,
    authorEmail: input.authorEmail,
    planoSlug: input.planoSlug,
    planoNome: input.planoNome,
    valorCentavos: input.valorCentavos,
    cicloMeses: CICLO_MESES[input.ciclo],
    backUrl: input.backUrl,
    notificationUrl: `${siteUrl}/api/webhooks/mercadopago`,
  });

  if (!assinatura) {
    throw new Error("Não foi possível iniciar a assinatura no Mercado Pago. Tente novamente em instantes.");
  }

  await prisma.author.update({
    where: { id: input.authorId },
    data: {
      mpPreapprovalId: assinatura.id,
      mpSubscriptionStatus: "pending",
      planoCiclo: input.ciclo,
      planoValorCentavos: input.valorCentavos,
    },
  });

  return assinatura.initPoint;
}

export async function criarAssinaturaPixAutomatico(input: {
  authorId: string;
  authorEmail: string;
  authorNome: string;
  cpf: string;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
}): Promise<{ qrCodePayload: string; qrCodeImage: string }> {
  const customerId = await criarOuBuscarCliente({ nome: input.authorNome, cpf: input.cpf, email: input.authorEmail });
  if (!customerId) {
    throw new Error("Não foi possível validar seus dados na Asaas. Confira o CPF e tente novamente.");
  }

  const autorizacao = await criarAutorizacaoPixAutomatico({
    customerId,
    frequency: FREQUENCIA_POR_CICLO[input.ciclo],
    contractId: input.authorId,
    valueCentavos: input.valorCentavos,
    description: `Assinatura ${input.planoNome}`,
  });

  if (!autorizacao) {
    throw new Error("Não foi possível gerar o Pix Automático. Tente novamente em instantes.");
  }

  await prisma.author.update({
    where: { id: input.authorId },
    data: {
      cpf: input.cpf,
      asaasPixCustomerId: customerId,
      asaasPixAutoAuthorizationId: autorizacao.id,
      asaasPixAutoStatus: "pending",
      planoCiclo: input.ciclo,
      planoValorCentavos: input.valorCentavos,
      planoPendente: input.planoNome,
    },
  });

  return { qrCodePayload: autorizacao.qrCodePayload, qrCodeImage: autorizacao.qrCodeImage };
}

export async function criarCadastroPendente(input: {
  nome: string;
  email: string;
  senhaHash: string;
  generos: string[];
  cidade: string;
  bio: string;
  planoSlug: string;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
  cpf: string;
}): Promise<{ qrCodePayload: string; qrCodeImage: string }> {
  const pendenteExistente = await prisma.pendingSignup.findUnique({ where: { email: input.email } });
  if (pendenteExistente) {
    if (pendenteExistente.asaasSubscriptionId) {
      await cancelarAssinaturaAsaas(pendenteExistente.asaasSubscriptionId);
    }
    if (pendenteExistente.asaasPixAutoAuthorizationId) {
      await cancelarAutorizacaoPixAutomatico(pendenteExistente.asaasPixAutoAuthorizationId);
    }
    await prisma.pendingSignup.delete({ where: { id: pendenteExistente.id } });
  }

  const customerId = await criarOuBuscarCliente({ nome: input.nome, cpf: input.cpf, email: input.email });
  if (!customerId) {
    throw new Error("Não foi possível validar seus dados na Asaas. Confira o CPF e tente novamente.");
  }

  const contractId = crypto.randomBytes(16).toString("hex");
  const autorizacao = await criarAutorizacaoPixAutomatico({
    customerId,
    frequency: FREQUENCIA_POR_CICLO[input.ciclo],
    contractId,
    valueCentavos: input.valorCentavos,
    description: `Assinatura ${input.planoNome}`,
  });

  if (!autorizacao) {
    throw new Error("Não foi possível gerar o Pix Automático. Tente novamente em instantes.");
  }

  await prisma.pendingSignup.create({
    data: {
      nome: input.nome,
      email: input.email,
      senhaHash: input.senhaHash,
      generos: input.generos,
      cidade: input.cidade,
      bio: input.bio,
      planoSlug: input.planoSlug,
      planoNome: input.planoNome,
      ciclo: input.ciclo,
      valorCentavos: input.valorCentavos,
      cpf: input.cpf,
      asaasPixCustomerId: customerId,
      asaasPixAutoAuthorizationId: autorizacao.id,
    },
  });

  return { qrCodePayload: autorizacao.qrCodePayload, qrCodeImage: autorizacao.qrCodeImage };
}

export async function criarCadastroPendenteAssinatura(input: {
  nome: string;
  email: string;
  senhaHash: string;
  generos: string[];
  cidade: string;
  bio: string;
  planoSlug: string;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
  cpf: string;
  telefone: string;
  cep: string;
  numero: string;
  complemento?: string;
}): Promise<{ checkoutUrl: string }> {
  const pendenteExistente = await prisma.pendingSignup.findUnique({ where: { email: input.email } });
  if (pendenteExistente) {
    if (pendenteExistente.asaasSubscriptionId) {
      await cancelarAssinaturaAsaas(pendenteExistente.asaasSubscriptionId);
    }
    if (pendenteExistente.asaasPixAutoAuthorizationId) {
      await cancelarAutorizacaoPixAutomatico(pendenteExistente.asaasPixAutoAuthorizationId);
    }
    await prisma.pendingSignup.delete({ where: { id: pendenteExistente.id } });
  }

  const customerId = await criarOuBuscarCliente({
    nome: input.nome,
    cpf: input.cpf,
    email: input.email,
    telefone: input.telefone,
    cep: input.cep,
    numero: input.numero,
    complemento: input.complemento,
  });
  if (!customerId) {
    throw new Error("Não foi possível validar seus dados na Asaas. Confira o CPF e tente novamente.");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const externalReference = crypto.randomBytes(16).toString("hex");

  const checkout = await criarCheckoutAssinaturaAsaas({
    customerId,
    cycle: CYCLE_POR_CICLO[input.ciclo],
    valueCentavos: input.valorCentavos,
    description: `Assinatura ${input.planoNome}`,
    externalReference,
    callback: {
      successUrl: `${siteUrl}/login?cadastro=sucesso`,
      cancelUrl: `${siteUrl}/cadastro`,
      expiredUrl: `${siteUrl}/cadastro`,
    },
  });

  if (!checkout) {
    throw new Error("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
  }

  await prisma.pendingSignup.create({
    data: {
      nome: input.nome,
      email: input.email,
      senhaHash: input.senhaHash,
      generos: input.generos,
      cidade: input.cidade,
      bio: input.bio,
      planoSlug: input.planoSlug,
      planoNome: input.planoNome,
      ciclo: input.ciclo,
      valorCentavos: input.valorCentavos,
      cpf: input.cpf,
      asaasCustomerId: customerId,
      asaasCheckoutReference: externalReference,
    },
  });

  return { checkoutUrl: checkout.link };
}

// Cria a cobrança única do plano. Sem "formaUnica": cartão parcelado do Premium+ (comportamento de sempre).
// Com "formaUnica" (Premium Nacional): Pix à vista ou cartão. Em qualquer caso devolve a "chave" que
// identifica a compra no webhook e é gravada em asaasParceladoInstallmentId (o que dá o acesso por período).
async function cobrarPlano(input: {
  customerId: string;
  valorCentavos: number;
  installmentCount: number;
  description: string;
  externalReference: string;
  formaUnica?: "pix" | "cartao";
}): Promise<{ invoiceUrl: string; chave: string } | null> {
  if (input.formaUnica) {
    return criarCobrancaPlanoUnico({
      customerId: input.customerId,
      valueCentavos: input.valorCentavos,
      forma: input.formaUnica,
      installmentCount: input.installmentCount,
      description: input.description,
      externalReference: input.externalReference,
    });
  }
  const cobranca = await criarCobrancaParcelada({
    customerId: input.customerId,
    totalValueCentavos: input.valorCentavos,
    installmentCount: input.installmentCount,
    description: input.description,
    externalReference: input.externalReference,
  });
  return cobranca ? { invoiceUrl: cobranca.invoiceUrl, chave: cobranca.installment } : null;
}

// Cadastro novo pagando parcelado no cartão (não é assinatura recorrente — ver
// criarCobrancaParcelada em lib/asaas.ts). Diferente do checkout de assinatura, o
// pagamento já é criado nessa chamada mesma (sem depender de a pessoa terminar um checkout
// hospedado depois) — por isso não precisa dos dados extras de telefone/CEP/número que o
// checkout RECURRENT exige, só nome+CPF+e-mail, igual ao Pix.
export async function criarCadastroPendenteParcelado(input: {
  nome: string;
  email: string;
  senhaHash: string;
  generos: string[];
  cidade: string;
  bio: string;
  planoSlug: string;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
  cpf: string;
  installmentCount: number;
  /** Plano de pagamento único (Premium Nacional): "pix" cobra à vista no Pix, "cartao" em 1x até N parcelas. */
  formaUnica?: "pix" | "cartao";
}): Promise<{ checkoutUrl: string }> {
  const pendenteExistente = await prisma.pendingSignup.findUnique({ where: { email: input.email } });
  if (pendenteExistente) {
    if (pendenteExistente.asaasSubscriptionId) {
      await cancelarAssinaturaAsaas(pendenteExistente.asaasSubscriptionId);
    }
    if (pendenteExistente.asaasPixAutoAuthorizationId) {
      await cancelarAutorizacaoPixAutomatico(pendenteExistente.asaasPixAutoAuthorizationId);
    }
    await prisma.pendingSignup.delete({ where: { id: pendenteExistente.id } });
  }

  const customerId = await criarOuBuscarCliente({ nome: input.nome, cpf: input.cpf, email: input.email });
  if (!customerId) {
    throw new Error("Não foi possível validar seus dados na Asaas. Confira o CPF e tente novamente.");
  }

  const externalReference = crypto.randomBytes(16).toString("hex");
  const cobranca = await cobrarPlano({
    customerId,
    valorCentavos: input.valorCentavos,
    installmentCount: input.installmentCount,
    description: `Assinatura ${input.planoNome}`,
    externalReference,
    formaUnica: input.formaUnica,
  });

  if (!cobranca) {
    throw new Error("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
  }

  await prisma.pendingSignup.create({
    data: {
      nome: input.nome,
      email: input.email,
      senhaHash: input.senhaHash,
      generos: input.generos,
      cidade: input.cidade,
      bio: input.bio,
      planoSlug: input.planoSlug,
      planoNome: input.planoNome,
      ciclo: input.ciclo,
      valorCentavos: input.valorCentavos,
      cpf: input.cpf,
      asaasCustomerId: customerId,
      asaasParceladoInstallmentId: cobranca.chave,
    },
  });

  return { checkoutUrl: cobranca.invoiceUrl };
}

export async function criarAssinaturaAsaasParaAutor(input: {
  authorId: string;
  authorEmail: string;
  authorNome: string;
  cpf: string;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
  telefone: string;
  cep: string;
  numero: string;
  complemento?: string;
}): Promise<string> {
  const customerId = await criarOuBuscarCliente({
    nome: input.authorNome,
    cpf: input.cpf,
    email: input.authorEmail,
    telefone: input.telefone,
    cep: input.cep,
    numero: input.numero,
    complemento: input.complemento,
  });
  if (!customerId) {
    throw new Error("Não foi possível validar seus dados na Asaas. Confira o CPF e tente novamente.");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const externalReference = crypto.randomBytes(16).toString("hex");

  const checkout = await criarCheckoutAssinaturaAsaas({
    customerId,
    cycle: CYCLE_POR_CICLO[input.ciclo],
    valueCentavos: input.valorCentavos,
    description: `Assinatura ${input.planoNome}`,
    externalReference,
    callback: {
      successUrl: `${siteUrl}/painel?assinatura=sucesso`,
      cancelUrl: `${siteUrl}/assinatura`,
      expiredUrl: `${siteUrl}/assinatura`,
    },
  });

  if (!checkout) {
    throw new Error("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
  }

  await prisma.author.update({
    where: { id: input.authorId },
    data: {
      cpf: input.cpf,
      asaasCustomerId: customerId,
      asaasCheckoutReference: externalReference,
      planoCiclo: input.ciclo,
      planoValorCentavos: input.valorCentavos,
      planoPendente: input.planoNome,
    },
  });

  return checkout.link;
}

// Autor já logado trocando/contratando plano parcelado no cartão (não é assinatura
// recorrente). Mesma observação de criarCadastroPendenteParcelado: só nome+CPF+e-mail, sem
// telefone/CEP/número.
export async function criarCobrancaParceladaParaAutor(input: {
  authorId: string;
  authorEmail: string;
  authorNome: string;
  cpf: string;
  planoNome: string;
  ciclo: CicloAssinatura;
  valorCentavos: number;
  installmentCount: number;
  /** Ver criarCadastroPendenteParcelado. */
  formaUnica?: "pix" | "cartao";
}): Promise<string> {
  const customerId = await criarOuBuscarCliente({ nome: input.authorNome, cpf: input.cpf, email: input.authorEmail });
  if (!customerId) {
    throw new Error("Não foi possível validar seus dados na Asaas. Confira o CPF e tente novamente.");
  }

  const externalReference = crypto.randomBytes(16).toString("hex");
  const cobranca = await cobrarPlano({
    customerId,
    valorCentavos: input.valorCentavos,
    installmentCount: input.installmentCount,
    description: `Assinatura ${input.planoNome}`,
    externalReference,
    formaUnica: input.formaUnica,
  });

  if (!cobranca) {
    throw new Error("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
  }

  await prisma.author.update({
    where: { id: input.authorId },
    data: {
      cpf: input.cpf,
      asaasCustomerId: customerId,
      asaasParceladoInstallmentId: cobranca.chave,
      planoCiclo: input.ciclo,
      planoValorCentavos: input.valorCentavos,
      planoPendente: input.planoNome,
    },
  });

  return cobranca.invoiceUrl;
}

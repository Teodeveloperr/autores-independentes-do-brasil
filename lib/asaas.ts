import "server-only";
import crypto from "node:crypto";

function getBaseUrl() {
  return process.env.ASAAS_BASE_URL || "https://api.asaas.com/v3";
}

function getAccessToken(): string | null {
  const token = process.env.ASAAS_API_KEY;
  if (!token) {
    console.error("[asaas] ASAAS_API_KEY não configurado no ambiente.");
    return null;
  }
  return token;
}

function hoje(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function criarOuBuscarCliente(input: {
  nome: string;
  cpf: string;
  email: string;
  // Só exigidos pela Asaas pra assinatura recorrente via cartão (checkout RECURRENT) —
  // o Pix Automático não precisa disso.
  telefone?: string;
  cep?: string;
  numero?: string;
  complemento?: string;
}): Promise<string | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  const cpfDigits = input.cpf.replace(/\D/g, "");
  const dadosEndereco: Record<string, string> = {};
  if (input.telefone) dadosEndereco.mobilePhone = input.telefone.replace(/\D/g, "");
  if (input.cep) dadosEndereco.postalCode = input.cep.replace(/\D/g, "");
  if (input.numero) dadosEndereco.addressNumber = input.numero;
  if (input.complemento) dadosEndereco.complement = input.complemento;

  try {
    const busca = await fetch(`${getBaseUrl()}/customers?cpfCnpj=${cpfDigits}`, {
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (busca.ok) {
      const data = (await busca.json()) as { data: Array<{ id: string }> };
      const existente = data.data?.[0];
      if (existente) {
        if (Object.keys(dadosEndereco).length > 0) {
          const atualizacao = await fetch(`${getBaseUrl()}/customers/${existente.id}`, {
            method: "PUT",
            headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(dadosEndereco),
          });
          if (!atualizacao.ok) {
            console.error("[asaas] Falha ao atualizar dados do cliente:", atualizacao.status, await atualizacao.text());
          }
        }
        return existente.id;
      }
    }

    const criacao = await fetch(`${getBaseUrl()}/customers`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ name: input.nome, cpfCnpj: cpfDigits, email: input.email, ...dadosEndereco }),
    });
    if (!criacao.ok) {
      console.error("[asaas] Falha ao criar cliente:", criacao.status, await criacao.text());
      return null;
    }
    const criado = (await criacao.json()) as { id: string };
    return criado.id;
  } catch (err) {
    console.error("[asaas] Falha ao criar/buscar cliente:", err);
    return null;
  }
}

export type CobrancaCriada = { id: string; invoiceUrl: string };

export async function criarCobranca(input: {
  customerId: string;
  valueCentavos: number;
  description: string;
  externalReference: string;
  /** Página do nosso site para onde a Asaas devolve o comprador depois do pagamento (opcional). */
  successUrl?: string;
}): Promise<CobrancaCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/payments`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        customer: input.customerId,
        billingType: "UNDEFINED",
        value: input.valueCentavos / 100,
        dueDate: hoje(),
        description: input.description,
        externalReference: input.externalReference,
        ...(input.successUrl ? { callback: { successUrl: input.successUrl, autoRedirect: true } } : {}),
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar cobrança:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; invoiceUrl: string };
    return { id: data.id, invoiceUrl: data.invoiceUrl };
  } catch (err) {
    console.error("[asaas] Falha ao criar cobrança:", err);
    return null;
  }
}

// Cobrança do contrato da Bienal: Pix ou cartão à vista, escolhido no site (não deixa a
// página da Asaas oferecer outras formas). Depois do pagamento a Asaas devolve a pessoa pra
// successUrl, que é a página do contrato no nosso site.
export async function criarCobrancaContrato(input: {
  customerId: string;
  valueCentavos: number;
  billingType: "PIX" | "CREDIT_CARD";
  description: string;
  externalReference: string;
  successUrl: string;
}): Promise<CobrancaCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  const vencimento = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  try {
    const res = await fetch(`${getBaseUrl()}/payments`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        customer: input.customerId,
        billingType: input.billingType,
        value: input.valueCentavos / 100,
        dueDate: vencimento,
        description: input.description,
        externalReference: input.externalReference,
        ...(input.successUrl ? { callback: { successUrl: input.successUrl, autoRedirect: true } } : {}),
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar cobrança do contrato:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; invoiceUrl: string };
    return { id: data.id, invoiceUrl: data.invoiceUrl };
  } catch (err) {
    console.error("[asaas] Falha ao criar cobrança do contrato:", err);
    return null;
  }
}

export type TransferenciaCriada = { id: string; status: string };

export async function criarTransferenciaPix(input: {
  valueCentavos: number;
  pixKey: string;
  pixKeyType: string;
  description: string;
  externalReference: string;
}): Promise<TransferenciaCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/transfers`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        value: input.valueCentavos / 100,
        pixAddressKey: input.pixKey,
        pixAddressKeyType: input.pixKeyType,
        operationType: "PIX",
        description: input.description,
        externalReference: input.externalReference,
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar transferência:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; status: string };
    return { id: data.id, status: data.status };
  } catch (err) {
    console.error("[asaas] Falha ao criar transferência:", err);
    return null;
  }
}

export type FrequenciaPixAutomatico = "MONTHLY" | "SEMIANNUALLY" | "ANNUALLY";

export type AutorizacaoPixAutomaticoCriada = { id: string; qrCodePayload: string; qrCodeImage: string };

export async function criarAutorizacaoPixAutomatico(input: {
  customerId: string;
  frequency: FrequenciaPixAutomatico;
  contractId: string;
  valueCentavos: number;
  description: string;
}): Promise<AutorizacaoPixAutomaticoCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  const value = input.valueCentavos / 100;

  try {
    const res = await fetch(`${getBaseUrl()}/pix/automatic/authorizations`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        customerId: input.customerId,
        frequency: input.frequency,
        contractId: input.contractId,
        startDate: hoje(),
        value,
        description: input.description,
        paymentCreationMode: "SUBSCRIPTION",
        immediateQrCode: {
          originalValue: value,
          expirationSeconds: 1800,
          description: input.description,
        },
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar autorização Pix Automático:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; payload?: string; encodedImage?: string };
    return {
      id: data.id,
      qrCodePayload: data.payload ?? "",
      qrCodeImage: data.encodedImage ?? "",
    };
  } catch (err) {
    console.error("[asaas] Falha ao criar autorização Pix Automático:", err);
    return null;
  }
}

export async function cancelarAutorizacaoPixAutomatico(id: string): Promise<boolean> {
  const accessToken = getAccessToken();
  if (!accessToken) return false;

  try {
    const res = await fetch(`${getBaseUrl()}/pix/automatic/authorizations/${id}`, {
      method: "DELETE",
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao cancelar autorização Pix Automático:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[asaas] Falha ao cancelar autorização Pix Automático:", err);
    return false;
  }
}

export type CobrancaParceladaCriada = { id: string; invoiceUrl: string; installment: string };

// Cobrança única parcelada no cartão (não é assinatura recorrente — o valor total já é
// "vendido" de uma vez, só dividido em N parcelas na fatura do cliente). Usa totalValue em
// vez de installmentValue pra deixar a Asaas calcular o valor de cada parcela (ela joga
// eventual diferença de arredondamento na última). billingType CREDIT_CARD (não UNDEFINED):
// como a pessoa já escolheu explicitamente "parcelar no cartão", a página de fatura
// hospedada não deve oferecer boleto/Pix como alternativa — só cartão, a plataforma nunca
// vê dado de cartão bruto, mesmo padrão já usado em criarCobranca.
export async function criarCobrancaParcelada(input: {
  customerId: string;
  totalValueCentavos: number;
  installmentCount: number;
  description: string;
  externalReference: string;
  /** Página do nosso site para onde a Asaas devolve o comprador depois do pagamento (opcional). */
  successUrl?: string;
}): Promise<CobrancaParceladaCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/payments`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        customer: input.customerId,
        billingType: "CREDIT_CARD",
        dueDate: hoje(),
        installmentCount: input.installmentCount,
        totalValue: input.totalValueCentavos / 100,
        description: input.description,
        externalReference: input.externalReference,
        ...(input.successUrl ? { callback: { successUrl: input.successUrl, autoRedirect: true } } : {}),
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar cobrança parcelada:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; invoiceUrl: string; installment?: string };
    if (!data.installment) {
      console.error("[asaas] Cobrança parcelada criada sem campo installment na resposta:", JSON.stringify(data));
      return null;
    }
    return { id: data.id, invoiceUrl: data.invoiceUrl, installment: data.installment };
  } catch (err) {
    console.error("[asaas] Falha ao criar cobrança parcelada:", err);
    return null;
  }
}

export type CobrancaPlanoUnicoCriada = { id: string; invoiceUrl: string; chave: string };

// Cobrança única de plano (sem renovação): Pix à vista, ou cartão em 1x até N parcelas. A pessoa já escolheu
// a forma, então a fatura hospedada só oferece ela. Devolve em "chave" o que identifica essa compra no
// webhook: o código do parcelamento (cartão parcelado) ou, quando não há parcelamento (Pix e cartão 1x),
// o próprio código da cobrança — é isso que fica gravado em asaasParceladoInstallmentId.
export async function criarCobrancaPlanoUnico(input: {
  customerId: string;
  valueCentavos: number;
  forma: "pix" | "cartao";
  installmentCount: number;
  description: string;
  externalReference: string;
}): Promise<CobrancaPlanoUnicoCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;
  const parcelado = input.forma === "cartao" && input.installmentCount > 1;

  try {
    const res = await fetch(`${getBaseUrl()}/payments`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        customer: input.customerId,
        billingType: input.forma === "pix" ? "PIX" : "CREDIT_CARD",
        dueDate: hoje(),
        ...(parcelado
          ? { installmentCount: input.installmentCount, totalValue: input.valueCentavos / 100 }
          : { value: input.valueCentavos / 100 }),
        description: input.description,
        externalReference: input.externalReference,
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar cobrança de plano:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; invoiceUrl: string; installment?: string };
    return { id: data.id, invoiceUrl: data.invoiceUrl, chave: data.installment ?? data.id };
  } catch (err) {
    console.error("[asaas] Falha ao criar cobrança de plano:", err);
    return null;
  }
}

export type CicloAssinaturaAsaas = "MONTHLY" | "SEMIANNUALLY" | "YEARLY";

export type AssinaturaAsaasCriada = { id: string; invoiceUrl: string };

export async function criarAssinaturaAsaas(input: {
  customerId: string;
  cycle: CicloAssinaturaAsaas;
  valueCentavos: number;
  description: string;
}): Promise<AssinaturaAsaasCriada | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/subscriptions`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        customer: input.customerId,
        billingType: "UNDEFINED",
        value: input.valueCentavos / 100,
        nextDueDate: hoje(),
        cycle: input.cycle,
        description: input.description,
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar assinatura:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string };
    const pagamentos = await fetch(`${getBaseUrl()}/payments?subscription=${data.id}`, {
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    let invoiceUrl = "";
    if (pagamentos.ok) {
      const pagData = (await pagamentos.json()) as { data: Array<{ invoiceUrl: string }> };
      invoiceUrl = pagData.data?.[0]?.invoiceUrl ?? "";
    }
    return { id: data.id, invoiceUrl };
  } catch (err) {
    console.error("[asaas] Falha ao criar assinatura:", err);
    return null;
  }
}

export type CheckoutAssinaturaCriado = { id: string; link: string };

// Ao contrário de criarAssinaturaAsaas (POST /v3/subscriptions), aqui a assinatura só é
// criada de fato na Asaas depois que a pessoa termina o pagamento no checkout — se ela
// desistir ou a sessão expirar, nada fica registrado do lado da Asaas (sem cobrança, sem
// boleto, sem DDA).
//
// A Asaas só permite CREDIT_CARD para chargeTypes RECURRENT (confirmado via erro real da
// API — Pix e débito exigem chargeTypes DETACHED, cobrança avulsa). Por isso esse checkout
// é só cartão de crédito; Pix recorrente é tratado à parte por criarAutorizacaoPixAutomatico.
export async function criarCheckoutAssinaturaAsaas(input: {
  customerId: string;
  cycle: CicloAssinaturaAsaas;
  valueCentavos: number;
  description: string;
  externalReference: string;
  callback: { successUrl: string; cancelUrl: string; expiredUrl: string };
}): Promise<CheckoutAssinaturaCriado | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/checkouts`, {
      method: "POST",
      headers: { access_token: accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        billingTypes: ["CREDIT_CARD"],
        chargeTypes: ["RECURRENT"],
        minutesToExpire: 60,
        customer: input.customerId,
        externalReference: input.externalReference,
        callback: input.callback,
        items: [{ name: input.description, quantity: 1, value: input.valueCentavos / 100 }],
        subscription: { cycle: input.cycle, nextDueDate: hoje() },
      }),
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao criar checkout de assinatura:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { id: string; link: string };
    return { id: data.id, link: data.link };
  } catch (err) {
    console.error("[asaas] Falha ao criar checkout de assinatura:", err);
    return null;
  }
}

export async function cancelarAssinaturaAsaas(id: string): Promise<boolean> {
  const accessToken = getAccessToken();
  if (!accessToken) return false;

  try {
    const res = await fetch(`${getBaseUrl()}/subscriptions/${id}`, {
      method: "DELETE",
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao cancelar assinatura:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[asaas] Falha ao cancelar assinatura:", err);
    return false;
  }
}

export type CobrancaAsaas = {
  id: string;
  subscription: string | null;
  customer: string | null;
  // Id do parcelamento (agrupa todas as parcelas de uma cobrança parcelada) — null pra
  // cobrança avulsa normal ou assinatura recorrente.
  installment: string | null;
  valueCentavos: number;
  // Valor que efetivamente cai na conta Asaas, já descontada a tarifa da Asaas.
  netValueCentavos: number | null;
  invoiceUrl: string;
  status: string;
  // Data de vencimento real dessa cobrança (formato "YYYY-MM-DD" devolvido pela Asaas) —
  // não confundir com a data de hoje: pra assinatura recorrente, a cobrança costuma ser
  // criada alguns dias antes do vencimento de fato.
  dueDate: string | null;
  // Data em que o pagamento foi efetivamente recebido ("YYYY-MM-DD"), quando já pago.
  paymentDate?: string | null;
};

export async function buscarCobranca(id: string): Promise<CobrancaAsaas | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/payments/${id}`, {
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao buscar cobrança:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as {
      id: string;
      subscription?: string | null;
      customer?: string | null;
      installment?: string | null;
      value: number;
      netValue?: number | null;
      invoiceUrl: string;
      status: string;
      dueDate?: string | null;
      paymentDate?: string | null;
    };
    return {
      id: data.id,
      subscription: data.subscription ?? null,
      customer: data.customer ?? null,
      installment: data.installment ?? null,
      valueCentavos: Math.round(data.value * 100),
      netValueCentavos: typeof data.netValue === "number" ? Math.round(data.netValue * 100) : null,
      invoiceUrl: data.invoiceUrl,
      status: data.status,
      dueDate: data.dueDate ?? null,
      paymentDate: data.paymentDate ?? null,
    };
  } catch (err) {
    console.error("[asaas] Falha ao buscar cobrança:", err);
    return null;
  }
}

export type AssinaturaAsaas = { id: string; status: string; value: number; nextDueDate: string; cycle: string };

export async function listarCobrancasDaAssinatura(subscriptionId: string): Promise<CobrancaAsaas[] | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/subscriptions/${subscriptionId}/payments`, {
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao listar cobranças da assinatura:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as {
      data: { id: string; subscription?: string | null; customer?: string | null; installment?: string | null; value: number; netValue?: number | null; invoiceUrl: string; status: string; dueDate?: string | null }[];
    };
    return data.data.map((c) => ({
      id: c.id,
      subscription: c.subscription ?? null,
      customer: c.customer ?? null,
      installment: c.installment ?? null,
      valueCentavos: Math.round(c.value * 100),
      netValueCentavos: typeof c.netValue === "number" ? Math.round(c.netValue * 100) : null,
      invoiceUrl: c.invoiceUrl,
      status: c.status,
      dueDate: c.dueDate ?? null,
    }));
  } catch (err) {
    console.error("[asaas] Falha ao listar cobranças da assinatura:", err);
    return null;
  }
}

export async function listarAssinaturasPorCliente(customerId: string): Promise<AssinaturaAsaas[] | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/subscriptions?customer=${encodeURIComponent(customerId)}`, {
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao listar assinaturas do cliente:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { data: AssinaturaAsaas[] };
    return data.data;
  } catch (err) {
    console.error("[asaas] Falha ao listar assinaturas do cliente:", err);
    return null;
  }
}

// Saldo real, ao vivo, da conta da plataforma na Asaas — o mesmo valor mostrado no
// dashboard deles em "Saldo em conta". Diferente de qualquer soma feita a partir dos
// nossos próprios registros: já reflete tudo que entrou e saiu da conta (repasses já
// executados, tarifas, qualquer movimentação manual), sem precisar reconstruir nada.
export async function buscarSaldoAsaas(): Promise<number | null> {
  const accessToken = getAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getBaseUrl()}/finance/balance`, {
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao buscar saldo em conta:", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { balance: number };
    return Math.round(data.balance * 100);
  } catch (err) {
    console.error("[asaas] Falha ao buscar saldo em conta:", err);
    return null;
  }
}

export async function cancelarCobranca(id: string): Promise<boolean> {
  const accessToken = getAccessToken();
  if (!accessToken) return false;

  try {
    const res = await fetch(`${getBaseUrl()}/payments/${id}`, {
      method: "DELETE",
      headers: { access_token: accessToken, Accept: "application/json" },
    });
    if (!res.ok) {
      console.error("[asaas] Falha ao cancelar cobrança:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[asaas] Falha ao cancelar cobrança:", err);
    return false;
  }
}

/** Cancela um parcelamento inteiro (todas as parcelas ainda não pagas). */
export async function cancelarParcelamento(installmentId: string): Promise<boolean> {
  const accessToken = getAccessToken();
  if (!accessToken) return false;
  try {
    const res = await fetch(`${getBaseUrl()}/installments/${installmentId}`, { method: "DELETE", headers: { access_token: accessToken, Accept: "application/json" } });
    if (!res.ok) {
      console.error("[asaas] Falha ao cancelar parcelamento:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[asaas] Falha ao cancelar parcelamento:", err);
    return false;
  }
}

export type CobrancaRecebida = { id: string; subscription: string | null; customer: string; valueCentavos: number; invoiceUrl: string; status: string; paymentDate: string | null };

/**
 * Busca todas as cobranças recebidas/confirmadas na Asaas num período — usado só pra
 * reconciliação manual (comparar com o que já está gravado no nosso banco), não faz
 * parte do fluxo normal de webhook.
 */
export async function listarCobrancasRecebidas(input: { desde: string; ate: string }): Promise<CobrancaRecebida[]> {
  const accessToken = getAccessToken();
  if (!accessToken) return [];

  const cobrancas: CobrancaRecebida[] = [];

  for (const status of ["RECEIVED", "CONFIRMED"] as const) {
    let offset = 0;
    const limit = 100;
    for (;;) {
      const params = new URLSearchParams({
        status,
        "paymentDate[ge]": input.desde,
        "paymentDate[le]": input.ate,
        offset: String(offset),
        limit: String(limit),
      });
      try {
        const res = await fetch(`${getBaseUrl()}/payments?${params.toString()}`, {
          headers: { access_token: accessToken, Accept: "application/json" },
        });
        if (!res.ok) {
          console.error("[asaas] Falha ao listar cobranças pra reconciliação:", res.status, await res.text());
          break;
        }
        const data = (await res.json()) as {
          data: Array<{ id: string; subscription?: string | null; customer: string; value: number; invoiceUrl: string; status: string; paymentDate?: string | null }>;
          hasMore: boolean;
        };
        for (const p of data.data) {
          cobrancas.push({
            id: p.id,
            subscription: p.subscription ?? null,
            customer: p.customer,
            valueCentavos: Math.round(p.value * 100),
            invoiceUrl: p.invoiceUrl,
            status: p.status,
            paymentDate: p.paymentDate ?? null,
          });
        }
        if (!data.hasMore) break;
        offset += limit;
      } catch (err) {
        console.error("[asaas] Falha ao listar cobranças pra reconciliação:", err);
        break;
      }
    }
  }

  return cobrancas;
}

export function verificarWebhookAsaas(token: string | null): boolean {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!esperado || !token) return false;

  const a = Buffer.from(token);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

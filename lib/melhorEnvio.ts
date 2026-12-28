import "server-only";
import { estimarCaixas, normalizarCep, type EntradaPacote, type GrupoDeCaixas } from "@/lib/pacoteImpressao";

// Cotação de frete do pedido de impressão pela API do Melhor Envio. SÓ cota: não compra etiqueta nem usa carteira.
// Variáveis: MELHOR_ENVIO_TOKEN (token pessoal com permissão shipping-calculate), MELHOR_ENVIO_CEP_ORIGEM (CEP da gráfica)
// e, opcional, MELHOR_ENVIO_URL (padrão: produção; use https://sandbox.melhorenvio.com.br para testar). Sem elas, a cotação
// fica indisponível e o pedido segue com "frete a confirmar".

export type OpcaoFrete = {
  /** Código do serviço no Melhor Envio. */
  id: string;
  /** "Correios PAC", "Jadlog .Package"... */
  nome: string;
  /** Valor para todas as caixas, em centavos. */
  centavos: number;
  /** Prazo em dias úteis (o maior entre as caixas). */
  prazoDias: number;
  caixas: number;
};

export type ResultadoCotacao = { ok: true; opcoes: OpcaoFrete[]; caixas: number } | { ok: false; motivo: "indisponivel" | "cep" | "falha"; mensagem: string };

const TEMPO_MAXIMO_MS = 12_000;

export function cotacaoDisponivel(): boolean {
  return !!process.env.MELHOR_ENVIO_TOKEN && !!normalizarCep(process.env.MELHOR_ENVIO_CEP_ORIGEM ?? "");
}

type ServicoApi = {
  id?: number | string;
  name?: string;
  price?: string | number;
  custom_price?: string | number;
  delivery_time?: number;
  custom_delivery_time?: number;
  company?: { name?: string };
  error?: string;
};

function paraCentavos(valor: string | number | undefined): number | null {
  const n = typeof valor === "number" ? valor : Number(String(valor ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** Cota UMA caixa do grupo e devolve os serviços disponíveis (id → preço da caixa e prazo). */
async function cotarGrupo(cepOrigem: string, cepDestino: string, g: GrupoDeCaixas, valorDeclaradoReais: number) {
  const base = (process.env.MELHOR_ENVIO_URL || "https://melhorenvio.com.br").replace(/\/+$/, "");
  const contato = process.env.EMAIL_CONTATO || "contato@autoresdobrasil.com.br";
  const resposta = await fetch(`${base}/api/v2/me/shipment/calculate`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.MELHOR_ENVIO_TOKEN}`,
      "User-Agent": `Autores Independentes do Brasil (${contato})`,
    },
    body: JSON.stringify({
      from: { postal_code: cepOrigem },
      to: { postal_code: cepDestino },
      products: [
        {
          id: "livros",
          width: g.larguraCm,
          height: g.alturaCm,
          length: g.comprimentoCm,
          weight: g.pesoKg,
          insurance_value: valorDeclaradoReais,
          quantity: 1,
        },
      ],
    }),
    signal: AbortSignal.timeout(TEMPO_MAXIMO_MS),
    cache: "no-store",
  });
  if (resposta.status === 422) return { cep: true as const };
  if (!resposta.ok) throw new Error(`Melhor Envio respondeu ${resposta.status}`);
  const corpo = (await resposta.json()) as unknown;
  const lista = Array.isArray(corpo) ? (corpo as ServicoApi[]) : [];
  const servicos = new Map<string, { nome: string; centavos: number; prazoDias: number }>();
  for (const s of lista) {
    if (s.error || s.id == null) continue;
    const centavos = paraCentavos(s.custom_price ?? s.price);
    if (centavos == null) continue;
    const empresa = s.company?.name ? `${s.company.name} ` : "";
    servicos.set(String(s.id), {
      nome: `${empresa}${s.name ?? "Frete"}`.trim(),
      centavos,
      prazoDias: Number(s.custom_delivery_time ?? s.delivery_time ?? 0) || 0,
    });
  }
  return { cep: false as const, servicos };
}

/**
 * Cota o frete do pedido inteiro: estima as caixas, cota uma de cada tipo e multiplica pelo número de caixas.
 * Fica só com os serviços que atendem todos os tipos de caixa.
 */
export async function cotarFretePedido(pedido: EntradaPacote, cepDestinoBruto: string, valorPedidoCentavos?: number): Promise<ResultadoCotacao> {
  if (!cotacaoDisponivel()) return { ok: false, motivo: "indisponivel", mensagem: "O cálculo de frete não está disponível agora. A nossa equipe confirma o frete depois." };
  const cepDestino = normalizarCep(cepDestinoBruto);
  if (!cepDestino) return { ok: false, motivo: "cep", mensagem: "Informe um CEP com 8 números." };
  const cepOrigem = normalizarCep(process.env.MELHOR_ENVIO_CEP_ORIGEM ?? "")!;

  const plano = estimarCaixas(pedido);
  if (!plano) return { ok: false, motivo: "falha", mensagem: "Preencha formato, páginas e tiragem para calcular o frete." };

  // Valor declarado por caixa: o valor do pedido dividido pelas caixas (mínimo de R$ 1).
  const declarado = Math.max(1, Math.round((valorPedidoCentavos ?? 10_000) / plano.totalCaixas / 100));

  try {
    const respostas = await Promise.all(plano.grupos.map((g) => cotarGrupo(cepOrigem, cepDestino, g, declarado)));
    if (respostas.some((r) => r.cep)) return { ok: false, motivo: "cep", mensagem: "Não encontramos esse CEP. Confira os números." };

    const porServico = new Map<string, OpcaoFrete>();
    const primeira = respostas[0];
    if (primeira.cep) return { ok: false, motivo: "cep", mensagem: "Não encontramos esse CEP. Confira os números." };
    for (const [id, base] of primeira.servicos) {
      let centavos = 0;
      let prazoDias = 0;
      let atende = true;
      plano.grupos.forEach((g, i) => {
        const r = respostas[i];
        const s = r.cep ? undefined : r.servicos.get(id);
        if (!s) {
          atende = false;
          return;
        }
        centavos += s.centavos * g.caixas;
        prazoDias = Math.max(prazoDias, s.prazoDias);
      });
      if (atende) porServico.set(id, { id, nome: base.nome, centavos, prazoDias, caixas: plano.totalCaixas });
    }
    const opcoes = [...porServico.values()].sort((a, b) => a.centavos - b.centavos);
    if (opcoes.length === 0) return { ok: false, motivo: "falha", mensagem: "Nenhuma transportadora atende esse CEP com este pedido. A nossa equipe calcula o frete depois." };
    return { ok: true, opcoes, caixas: plano.totalCaixas };
  } catch (err) {
    console.error("[melhor-envio] Falha ao cotar o frete:", err);
    return { ok: false, motivo: "falha", mensagem: "Não foi possível calcular o frete agora. A nossa equipe confirma depois." };
  }
}

/** Texto gravado no pedido para a opção escolhida. */
export function descreverOpcaoFrete(o: OpcaoFrete): string {
  const prazo = o.prazoDias > 0 ? `, ${o.prazoDias} dia${o.prazoDias === 1 ? "" : "s"} úteis` : "";
  return `${o.nome}${prazo}, ${o.caixas} caixa${o.caixas === 1 ? "" : "s"}`;
}

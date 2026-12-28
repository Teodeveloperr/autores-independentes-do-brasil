// Estimativa de peso e de caixas de um pedido de impressão, para cotar o frete. Função pura (sem servidor), por isso testável.
// É uma ESTIMATIVA: o peso real depende do papel da gráfica. A equipe confirma o valor final do frete.

import { medidasDoFormato } from "./impressao";
import { formatarReais } from "./precoImpressao";

export type EntradaPacote = {
  formato: string;
  paginas: number;
  tiragem: number;
  mioloPapel: string;
  capaPapel: string;
  encadernacao: string;
  orelhas?: boolean;
};

export type GrupoDeCaixas = {
  /** Quantas caixas iguais há neste grupo. */
  caixas: number;
  /** Exemplares dentro de cada caixa deste grupo. */
  exemplares: number;
  larguraCm: number;
  alturaCm: number;
  comprimentoCm: number;
  pesoKg: number;
};

export type PlanoDeCaixas = {
  pesoExemplarGramas: number;
  espessuraExemplarCm: number;
  grupos: GrupoDeCaixas[];
  totalCaixas: number;
};

/** Peso máximo de uma caixa (os Correios aceitam até 30 kg; fica abaixo para não estourar com a embalagem). */
const PESO_MAX_CAIXA_KG = 20;
/** Altura máxima da pilha de livros em uma caixa. */
const ALTURA_MAX_CAIXA_CM = 40;
/** Folga da embalagem em cada lado da caixa. */
const FOLGA_CM = 1;
/** Peso da embalagem de cada caixa, em gramas, mais 4% do conteúdo. */
const EMBALAGEM_FIXA_G = 150;
/** Mínimos aceitos pelos Correios para uma caixa (cm): comprimento, largura, altura. */
const MIN_CAIXA = { comprimento: 16, largura: 11, altura: 2 };

/** Gramatura (g/m²) tirada do nome do papel ("Offset 75g" → 75). */
export function gramaturaDoPapel(nome: string, padrao: number): number {
  const m = nome.match(/(\d+)\s*g\b/i);
  return m ? Number(m[1]) : padrao;
}

export function estimarCaixas(e: EntradaPacote): PlanoDeCaixas | null {
  const medidas = medidasDoFormato(e.formato) ?? (/^A5\b/i.test(e.formato.trim()) ? { largura: 14.8, altura: 21 } : null);
  if (!medidas || !(e.paginas >= 1) || !(e.tiragem >= 1)) return null;
  const { largura, altura } = medidas;

  const gramaturaMiolo = gramaturaDoPapel(e.mioloPapel, 80);
  const folhas = Math.ceil(e.paginas / 2);
  const areaM2 = (largura * altura) / 10_000;
  const mioloG = folhas * gramaturaMiolo * areaM2;
  // Espessura de uma folha: cerca de 0,0013 mm por g/m² (offset 75g ≈ 0,1 mm).
  const lombadaCm = (folhas * gramaturaMiolo * 0.0013) / 10;

  const capaDura = /capa dura/i.test(e.encadernacao);
  const gramaturaCapa = gramaturaDoPapel(e.capaPapel, 300);
  const orelhasCm = e.orelhas ? 16 : 0;
  const capaG = ((2 * largura + lombadaCm + orelhasCm) * altura * gramaturaCapa) / 10_000;
  // Capa dura: duas placas de papelão de 2 mm (cerca de 0,18 g/cm²).
  const papelaoG = capaDura ? 2 * largura * altura * 0.18 : 0;
  const ferragemG = /espiral|wire-o/i.test(e.encadernacao) ? 15 : 0;

  const pesoExemplarGramas = mioloG + capaG + papelaoG + ferragemG;
  const espessuraExemplarCm = lombadaCm + (capaDura ? 0.8 : 0.1);

  const porPeso = Math.floor((PESO_MAX_CAIXA_KG * 1000) / (pesoExemplarGramas * 1.04));
  const porAltura = Math.floor((ALTURA_MAX_CAIXA_CM - 2 * FOLGA_CM) / espessuraExemplarCm);
  const porCaixa = Math.max(1, Math.min(porPeso, porAltura, e.tiragem));

  const montar = (caixas: number, exemplares: number): GrupoDeCaixas => ({
    caixas,
    exemplares,
    larguraCm: Math.max(MIN_CAIXA.largura, Math.ceil(largura + 2 * FOLGA_CM)),
    comprimentoCm: Math.max(MIN_CAIXA.comprimento, Math.ceil(altura + 2 * FOLGA_CM)),
    alturaCm: Math.max(MIN_CAIXA.altura, Math.ceil(exemplares * espessuraExemplarCm + 2 * FOLGA_CM)),
    pesoKg: Math.max(0.1, Math.round(((exemplares * pesoExemplarGramas * 1.04 + EMBALAGEM_FIXA_G) / 1000) * 100) / 100),
  });

  // Caixas equilibradas: o mínimo de caixas e os livros bem divididos (evita uma última caixa com 1 ou 2 livros, que encarece o frete).
  const total = Math.ceil(e.tiragem / porCaixa);
  const base = Math.floor(e.tiragem / total);
  const comMais = e.tiragem - base * total;
  const grupos: GrupoDeCaixas[] = [];
  if (comMais > 0) grupos.push(montar(comMais, base + 1));
  if (total - comMais > 0) grupos.push(montar(total - comMais, base));

  return {
    pesoExemplarGramas: Math.round(pesoExemplarGramas),
    espessuraExemplarCm: Math.round(espessuraExemplarCm * 100) / 100,
    grupos,
    totalCaixas: total,
  };
}

/** Só os dígitos do CEP, ou null se não tiver 8. */
export function normalizarCep(valor: string): string | null {
  const d = String(valor ?? "").replace(/\D/g, "");
  return d.length === 8 ? d : null;
}

/** "01018020" → "01018-020". */
export function formatarCep(valor: string): string {
  const d = String(valor ?? "").replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Linhas de entrega: CEP informado e o frete estimado (ou "a confirmar"). Vazio se a pessoa não informou CEP. */
export function linhasDeEntrega(pedido: { cepEntrega?: string | null; freteCentavos?: number | null; freteServico?: string | null }): Array<[string, string]> {
  if (!pedido.cepEntrega) return [];
  const frete = pedido.freteCentavos != null ? `${formatarReais(pedido.freteCentavos)} (estimativa: ${pedido.freteServico ?? "serviço escolhido"})` : "A confirmar pela equipe";
  return [
    ["CEP de entrega", formatarCep(pedido.cepEntrega)],
    ["Frete", frete],
  ];
}

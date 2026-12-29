// Regras do direito de participação em bienais do plano Autor Premium Nacional. Sem dependência de servidor: é
// usado na tela de escolha (painel) e conferido de novo no servidor.
//
// O autor escolhe UMA bienal (e então fica com 4h) ou DUAS bienais (2h em cada). Cada bienal tem uma agenda própria:
//  - Rio e Pernambuco: blocos de 2h. Em uma bienal só, são 2 blocos (seguidos ou separados, no mesmo dia ou em dias diferentes).
//  - Sergipe: a agenda só tem blocos de 4h, então a participação ocupa 1 bloco de 4h.
//  - Ceará: a agenda é por dia (a equipe define as horas), então a participação ocupa 1 dia.

import * as rio from "@/lib/contrato/config";
import * as sergipe from "@/lib/contratoSergipe/config";
import * as pernambuco from "@/lib/contratoPernambuco/config";
import * as ceara from "@/lib/contratoCeara/config";
import { PLANO_EDITORA_PREMIUM, PLANO_PREMIUM_PLUS_NACIONAL, ESPACOS_MAX_EDITORA_PREMIUM } from "@/lib/plans";

/** Premium+ Nacional: 16h no total, em até 4 bienais, sempre em múltiplos de 4h por bienal. */
export const HORAS_PREMIUM_PLUS_NACIONAL = 16;
export const UNIDADES_PREMIUM_PLUS_NACIONAL = 4; // 4 unidades de 4h
export const BIENAIS_MAX_NACIONAL = 2;
export const BIENAIS_MAX_PREMIUM_PLUS_NACIONAL = 4;

export function ehPremiumPlusNacionalPlano(plano: string | undefined): boolean {
  return plano === PLANO_PREMIUM_PLUS_NACIONAL;
}

/** Editora Premium: 1 bienal, de 1 até 4 espaços (Rio/Pernambuco: 2h cada; Sergipe: bloco de 4h; Ceará: dia de presença). */
export function ehEditoraPremiumPlano(plano: string | undefined): boolean {
  return plano === PLANO_EDITORA_PREMIUM;
}

/** Horas de participação que um bloco vale (uma "unidade" de 4h tem `blocos.uma` blocos). */
export function horasDoSlot(bienal: BienalNacionalId): number {
  return 4 / CONFIG_BIENAL[bienal].blocos.uma;
}

export function horasEscolhidas(slots: SlotNacional[]): number {
  return slots.reduce((soma, s) => soma + horasDoSlot(s.bienal), 0);
}

export const BIENAIS_NACIONAL = ["ceara", "sergipe", "rio", "pernambuco"] as const;
export type BienalNacionalId = (typeof BIENAIS_NACIONAL)[number];

export type SlotNacional = { bienal: BienalNacionalId; dia: string; horaInicio: number };

/** Quantos dias antes do início da bienal o autor ainda escolhe e troca sozinho (depois, só a administração). */
export const DIAS_ANTES_PARA_TROCAR = 30;

type ConfigBienal = {
  nome: string;
  /** Primeiro dia da bienal (AAAA-MM-DD). */
  inicio: string;
  dias: readonly string[];
  /** Horas de início dos blocos do dia (0 = dia inteiro). */
  horasDoDia: (dia: string) => number[];
  /** Duração de um bloco em horas (null = dia inteiro). */
  duracaoHoras: number | null;
  capacidade: number;
  /** Quantos blocos a participação ocupa: em uma bienal só (4h) ou em duas (2h em cada). */
  blocos: { uma: number; duas: number };
  /** Texto curto do que o autor escolhe. */
  unidade: string;
};

export const CONFIG_BIENAL: Record<BienalNacionalId, ConfigBienal> = {
  ceara: {
    nome: "Bienal do Ceará 2027",
    inicio: ceara.DIAS_BIENAL[0],
    dias: ceara.DIAS_BIENAL,
    horasDoDia: () => [ceara.HORA_DIA_INTEIRO],
    duracaoHoras: null,
    capacidade: ceara.CAPACIDADE_DIA,
    blocos: { uma: 1, duas: 1 },
    unidade: "dia de presença",
  },
  sergipe: {
    nome: "Bienal de Sergipe 2027",
    inicio: sergipe.DIAS_BIENAL[0],
    dias: sergipe.DIAS_BIENAL,
    horasDoDia: () => sergipe.horasDosPeriodos(),
    duracaoHoras: sergipe.DURACAO_PERIODO_HORAS,
    capacidade: sergipe.CAPACIDADE_PERIODO,
    blocos: { uma: 1, duas: 1 },
    unidade: "bloco de 4h",
  },
  rio: {
    nome: "Bienal do Livro Rio 2027",
    inicio: rio.DIAS_BIENAL[0],
    dias: rio.DIAS_BIENAL,
    horasDoDia: () => rio.horasInicioDoEspaco("balcao"),
    duracaoHoras: rio.ESPACOS.balcao.duracaoHoras,
    capacidade: rio.ESPACOS.balcao.capacidade,
    blocos: { uma: 2, duas: 1 },
    unidade: "bloco de 2h",
  },
  pernambuco: {
    nome: "Bienal de Pernambuco 2027",
    inicio: pernambuco.DIAS_BIENAL[0],
    dias: pernambuco.DIAS_BIENAL,
    horasDoDia: (dia) => pernambuco.horasDosBlocos(dia),
    duracaoHoras: pernambuco.DURACAO_BLOCO_HORAS,
    capacidade: pernambuco.CAPACIDADE_BLOCO,
    blocos: { uma: 2, duas: 1 },
    unidade: "bloco de 2h",
  },
};

export function bienalValida(valor: string): valor is BienalNacionalId {
  return (BIENAIS_NACIONAL as readonly string[]).includes(valor);
}

/** Chave da vaga no mapa de ocupação de cada bienal (o Rio mistura balcão e auditório na mesma agenda). */
export function chaveOcupacao(bienal: BienalNacionalId, dia: string, horaInicio: number): string {
  return bienal === "rio" ? `balcao|${dia}|${horaInicio}` : `${dia}|${horaInicio}`;
}

export function chaveSlot(s: SlotNacional): string {
  return `${s.bienal}|${s.dia}|${s.horaInicio}`;
}

function dataCurta(dia: string): string {
  const [ano, mes, d] = dia.split("-");
  return `${d}/${mes}/${ano}`;
}

export function rotuloSlot(s: SlotNacional): string {
  const c = CONFIG_BIENAL[s.bienal];
  if (c.duracaoHoras === null) return `${dataCurta(s.dia)} (dia de presença)`;
  const h = (n: number) => String(n).padStart(2, "0");
  return `${dataCurta(s.dia)}, das ${h(s.horaInicio)}h às ${h(s.horaInicio + c.duracaoHoras)}h`;
}

/** Ordena por bienal (ordem do calendário), depois dia e hora. */
export function ordenarSlots(slots: SlotNacional[]): SlotNacional[] {
  return [...slots].sort(
    (a, b) => BIENAIS_NACIONAL.indexOf(a.bienal) - BIENAIS_NACIONAL.indexOf(b.bienal) || a.dia.localeCompare(b.dia) || a.horaInicio - b.horaInicio
  );
}

function hojeEmBrasilia(agora: Date): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Último dia em que o autor escolhe ou troca sozinho a participação nessa bienal. */
export function prazoTrocaBienal(bienal: BienalNacionalId): string {
  return somarDias(CONFIG_BIENAL[bienal].inicio, -DIAS_ANTES_PARA_TROCAR);
}

/** O autor ainda pode escolher ou trocar a participação nessa bienal sozinho? */
export function bienalAbertaParaTroca(bienal: BienalNacionalId, agora: Date = new Date()): boolean {
  return hojeEmBrasilia(agora) <= prazoTrocaBienal(bienal);
}

/** A bienal acontece enquanto o plano ainda vale (sem data de validade conhecida, não restringe). */
export function bienalDentroDoPlano(bienal: BienalNacionalId, validoAte: string | null): boolean {
  return !validoAte || CONFIG_BIENAL[bienal].inicio <= validoAte;
}

/** Bienais em que o autor pode escolher horário agora. */
export function bienaisDisponiveis(validoAte: string | null, agora: Date = new Date()): BienalNacionalId[] {
  return BIENAIS_NACIONAL.filter((b) => bienalAbertaParaTroca(b, agora) && bienalDentroDoPlano(b, validoAte));
}

/** Quantos blocos a bienal pede, conforme o autor participe de 1 ou 2 bienais. */
export function blocosExigidos(bienal: BienalNacionalId, quantasBienais: number): number {
  return quantasBienais >= 2 ? CONFIG_BIENAL[bienal].blocos.duas : CONFIG_BIENAL[bienal].blocos.uma;
}

export function resumoDireito(bienal: BienalNacionalId, quantasBienais: number): string {
  const c = CONFIG_BIENAL[bienal];
  const n = blocosExigidos(bienal, quantasBienais);
  if (c.duracaoHoras === null) return "Escolha 1 dia de presença. A equipe define as horas do dia.";
  if (n === 1) return `Escolha 1 ${c.unidade}${c.duracaoHoras === 4 ? "." : ` (${quantasBienais >= 2 ? "2h em cada bienal" : "4h no total"}).`}`;
  return `Escolha 2 blocos de 2h (4h no total), seguidos ou separados, no mesmo dia ou em dias diferentes.`;
}

/**
 * Confere uma escolha completa. `existentes` são os blocos já gravados do autor: numa bienal que já passou do prazo de
 * troca, a escolha precisa ser exatamente igual ao que já estava gravado. Devolve a mensagem de erro, ou null.
 */
export function validarEscolhaNacional(
  selecao: SlotNacional[],
  opcoes: { agora?: Date; validoAte?: string | null; existentes?: SlotNacional[]; plano?: string } = {}
): string | null {
  const premiumPlus = ehPremiumPlusNacionalPlano(opcoes.plano);
  const editora = ehEditoraPremiumPlano(opcoes.plano);
  const maxBienais = editora ? 1 : premiumPlus ? BIENAIS_MAX_PREMIUM_PLUS_NACIONAL : BIENAIS_MAX_NACIONAL;
  const agora = opcoes.agora ?? new Date();
  const existentes = opcoes.existentes ?? [];
  if (selecao.length === 0) return "Escolha ao menos uma bienal, o dia e o horário.";

  const vistos = new Set<string>();
  const porBienal = new Map<BienalNacionalId, SlotNacional[]>();
  for (const s of selecao) {
    if (!bienalValida(s.bienal)) return "Bienal inválida.";
    const c = CONFIG_BIENAL[s.bienal];
    if (!c.dias.includes(s.dia)) return `Escolha um dia da ${c.nome}.`;
    if (!c.horasDoDia(s.dia).includes(s.horaInicio)) return `Escolha um dos horários disponíveis da ${c.nome}.`;
    const chave = chaveSlot(s);
    if (vistos.has(chave)) return "Você escolheu o mesmo horário duas vezes.";
    vistos.add(chave);
    porBienal.set(s.bienal, [...(porBienal.get(s.bienal) ?? []), s]);
  }

  if (porBienal.size > maxBienais) return editora ? "O plano dá direito a participar de 1 bienal." : `O plano dá direito a participar de até ${maxBienais} bienais.`;
  if (editora && selecao.length > ESPACOS_MAX_EDITORA_PREMIUM) return `O plano dá direito a até ${ESPACOS_MAX_EDITORA_PREMIUM} espaços na bienal.`;

  for (const [bienal, slots] of porBienal) {
    const c = CONFIG_BIENAL[bienal];
    const antigos = existentes.filter((e) => e.bienal === bienal);
    if (!bienalAbertaParaTroca(bienal, agora)) {
      const iguais = antigos.length === slots.length && slots.every((s) => antigos.some((a) => chaveSlot(a) === chaveSlot(s)));
      if (!iguais) return `O prazo para trocar a participação na ${c.nome} já passou. Fale com a administração.`;
      if (editora) continue;
      if (premiumPlus && slots.length % c.blocos.uma !== 0) return `A participação na ${c.nome} precisa ser em múltiplos de 4 horas.`;
      continue;
    }
    const mudou = !(antigos.length === slots.length && slots.every((s) => antigos.some((a) => chaveSlot(a) === chaveSlot(s))));
    if (mudou && !bienalDentroDoPlano(bienal, opcoes.validoAte ?? null)) {
      return `A ${c.nome} acontece depois do vencimento do seu plano. Renove o plano para participar.`;
    }
    if (editora) continue;
    if (premiumPlus) {
      if (slots.length % c.blocos.uma !== 0) return `Na ${c.nome}, escolha de 4 em 4 horas (${c.blocos.uma === 1 ? "1 bloco" : c.blocos.uma + " blocos de 2h"} por vez).`;
      continue;
    }
    const esperado = blocosExigidos(bienal, porBienal.size);
    if (slots.length !== esperado) {
      return porBienal.size === 1
        ? `Com uma só bienal, você participa por 4 horas: ${resumoDireito(bienal, 1).replace(/^Escolha/, "escolha")}`
        : `Com duas bienais, você participa por 2 horas em cada. ${c.nome}: ${resumoDireito(bienal, 2).replace(/^Escolha/, "escolha")}`;
    }
  }
  if (premiumPlus) {
    const horas = horasEscolhidas(selecao);
    if (horas < HORAS_PREMIUM_PLUS_NACIONAL) return `Distribua as ${HORAS_PREMIUM_PLUS_NACIONAL} horas do plano: faltam ${HORAS_PREMIUM_PLUS_NACIONAL - horas}h.`;
    if (horas > HORAS_PREMIUM_PLUS_NACIONAL) return `O plano tem ${HORAS_PREMIUM_PLUS_NACIONAL} horas de participação: você escolheu ${horas}h.`;
  }
  return null;
}

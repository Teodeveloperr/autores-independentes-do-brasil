import "server-only";
import { prisma } from "@/lib/db";
import { PLANOS_COM_BIENAL_NACIONAL } from "@/lib/plans";
import {
  CAPACIDADE_BLOCO,
  CAPACIDADE_DIA,
  DIAS_BIENAL,
  HORA_DIA_INTEIRO,
  PACOTES,
  chaveHorario,
  horasDosBlocos,
  type HorarioEscolhido,
  type PacoteContrato,
} from "./config";

// Agenda da Bienal de Pernambuco. O Lançamento reserva um bloco de 2h (a partir da abertura do dia). Toda escrita passa
// por uma transação com trava (advisory lock) do Postgres: duas pessoas escolhendo o mesmo bloco ao mesmo tempo são
// atendidas uma de cada vez, e a segunda recebe o aviso de horário lotado. Os dias de presença do Standard e do Single
// são gravados com HORA_DIA_INTEIRO e aceitam até CAPACIDADE_DIA autores por dia.

export const LOCK_AGENDA = 7305201;

/** Vagas do dia de presença (horaInicio 0) ou do bloco de lançamento. */
function capacidadeDe(horaInicio: number): number {
  return horaInicio === HORA_DIA_INTEIRO ? CAPACIDADE_DIA : CAPACIDADE_BLOCO;
}

type Cliente = Pick<typeof prisma, "contratoPernambucoReserva" | "reservaBienalNacional">;

function diaIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Quantas reservas válidas (blocos de lançamento e dias de presença) existem em cada período (confirmadas, ou ainda dentro do prazo). */
export async function carregarOcupacao(opcoes: { ignorarContratoId?: string; ignorarAutorId?: string; cliente?: Cliente } = {}): Promise<Record<string, number>> {
  const db = opcoes.cliente ?? prisma;
  const reservas = await db.contratoPernambucoReserva.findMany({
    where: {
      OR: [{ status: "confirmado" }, { status: "reservado", expiraEm: { gt: new Date() } }],
      ...(opcoes.ignorarContratoId ? { contratoId: { not: opcoes.ignorarContratoId } } : {}),
    },
    select: { dia: true, horaInicio: true },
  });
  // Autores do plano Premium Nacional que escolheram horário nesta bienal também ocupam vaga.
  const doNacional = await db.reservaBienalNacional.findMany({
    where: {
      bienal: "pernambuco",
      author: { plano: { in: PLANOS_COM_BIENAL_NACIONAL }, status: "ativo" },
      ...(opcoes.ignorarAutorId ? { authorId: { not: opcoes.ignorarAutorId } } : {}),
    },
    select: { dia: true, horaInicio: true },
  });
  const ocupacao: Record<string, number> = {};
  for (const r of [...reservas, ...doNacional]) {
    const chave = chaveHorario({ dia: diaIso(r.dia), horaInicio: r.horaInicio });
    ocupacao[chave] = (ocupacao[chave] ?? 0) + 1;
  }
  return ocupacao;
}

/** Confere se a escolha respeita o que o pacote dá direito. Devolve a mensagem de erro, ou null. */
export function validarSelecao(pacote: PacoteContrato, selecao: HorarioEscolhido[]): string | null {
  const direitos = PACOTES[pacote];
  const diasValidos = DIAS_BIENAL as readonly string[];

  if (direitos.tipoAgenda === "nenhuma") {
    return selecao.length === 0 ? null : "O pacote Premium não tem dias nem horário para escolher.";
  }
  if (direitos.tipoAgenda === "dias") {
    if (selecao.length !== direitos.diasPresenca || new Set(selecao.map((h) => h.dia)).size !== selecao.length) {
      return `Escolha ${direitos.diasPresenca} dias diferentes de presença.`;
    }
    for (const h of selecao) {
      if (!diasValidos.includes(h.dia)) return "Escolha dias entre 1 e 10 de outubro de 2027.";
      if (h.horaInicio !== HORA_DIA_INTEIRO) return "Escolha os dias de presença de novo.";
    }
    return null;
  }
  if (selecao.length !== 1) return "Escolha o dia e o horário do lançamento.";
  const [h] = selecao;
  if (!diasValidos.includes(h.dia)) return "Escolha um dia entre 1 e 10 de outubro de 2027.";
  if (!horasDosBlocos(h.dia).includes(h.horaInicio)) return "Escolha um dos horários disponíveis.";
  return null;
}

export type ResultadoReserva = { ok: true } | { ok: false; erro: string };

/** Substitui as reservas do contrato pelas novas, se todos os blocos de lançamento ainda tiverem vaga. */
export async function reservarHorarios(contratoId: string, selecao: HorarioEscolhido[], expiraEm: Date): Promise<ResultadoReserva> {
  if (selecao.length === 0) {
    await prisma.contratoPernambucoReserva.deleteMany({ where: { contratoId } });
    return { ok: true };
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
    const ocupacao = await carregarOcupacao({ ignorarContratoId: contratoId, cliente: tx as unknown as Cliente });

    for (const h of selecao) {
      if ((ocupacao[chaveHorario(h)] ?? 0) >= capacidadeDe(h.horaInicio)) {
        return { ok: false as const, erro: "O horário escolhido acabou de ser ocupado. Escolha outro horário." };
      }
    }

    await tx.contratoPernambucoReserva.deleteMany({ where: { contratoId } });
    await tx.contratoPernambucoReserva.createMany({
      data: selecao.map((h) => ({ contratoId, dia: new Date(`${h.dia}T00:00:00Z`), horaInicio: h.horaInicio, status: "reservado", expiraEm })),
    });
    return { ok: true as const };
  });
}

/** Prorroga o prazo das reservas ainda não pagas (usado quando o contrato é assinado). */
export async function prorrogarReservas(contratoId: string, expiraEm: Date) {
  await prisma.contratoPernambucoReserva.updateMany({ where: { contratoId, status: "reservado" }, data: { expiraEm } });
}

/**
 * Torna definitivas as reservas do contrato pago. Se o prazo da reserva já tinha vencido e outra
 * pessoa ocupou o bloco nesse meio tempo, ainda assim confirma (a pessoa pagou) e devolve
 * conflito = true pra a administração resolver no painel.
 */
export async function confirmarReservas(contratoId: string): Promise<{ conflito: boolean }> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
    const proprias = await tx.contratoPernambucoReserva.findMany({ where: { contratoId } });
    const ocupacao = await carregarOcupacao({ ignorarContratoId: contratoId, cliente: tx as unknown as Cliente });

    let conflito = false;
    for (const r of proprias) {
      if ((ocupacao[chaveHorario({ dia: diaIso(r.dia), horaInicio: r.horaInicio })] ?? 0) >= capacidadeDe(r.horaInicio)) conflito = true;
    }
    await tx.contratoPernambucoReserva.updateMany({ where: { contratoId }, data: { status: "confirmado", expiraEm: null } });
    return { conflito };
  });
}

/** As escolhas da agenda de um contrato, em ordem de data e hora, a partir das reservas gravadas. */
export function horariosDasReservas(reservas: { dia: Date; horaInicio: number }[]): HorarioEscolhido[] {
  return reservas
    .map((r) => ({ dia: diaIso(r.dia), horaInicio: r.horaInicio }))
    .sort((a, b) => a.dia.localeCompare(b.dia) || a.horaInicio - b.horaInicio);
}

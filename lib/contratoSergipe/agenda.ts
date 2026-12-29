import "server-only";
import { prisma } from "@/lib/db";
import { PLANOS_COM_BIENAL_NACIONAL } from "@/lib/plans";
import {
  CAPACIDADE_PERIODO,
  DIAS_BIENAL,
  PACOTES,
  chaveHorario,
  horasInicioDoPacote,
  periodosOcupados,
  type HorarioEscolhido,
  type PacoteContrato,
} from "./config";

// Agenda do lançamento da Bienal de Sergipe. Cada reserva é um bloco de 4h (a partir das 9h). Toda escrita passa por uma transação com trava (advisory lock) do
// Postgres: duas pessoas escolhendo o mesmo período ao mesmo tempo são atendidas uma de cada vez,
// e a segunda recebe o aviso de horário lotado.

export const LOCK_AGENDA = 7305101;

type Cliente = Pick<typeof prisma, "contratoSergipeReserva" | "reservaBienalNacional">;

function diaIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Quantas reservas válidas existem em cada período (confirmadas, ou ainda dentro do prazo). */
export async function carregarOcupacao(opcoes: { ignorarContratoId?: string; ignorarAutorId?: string; cliente?: Cliente } = {}): Promise<Record<string, number>> {
  const db = opcoes.cliente ?? prisma;
  const reservas = await db.contratoSergipeReserva.findMany({
    where: {
      OR: [{ status: "confirmado" }, { status: "reservado", expiraEm: { gt: new Date() } }],
      ...(opcoes.ignorarContratoId ? { contratoId: { not: opcoes.ignorarContratoId } } : {}),
    },
    select: { dia: true, horaInicio: true },
  });
  // Autores do plano Premium Nacional que escolheram horário nesta bienal também ocupam vaga.
  const doNacional = await db.reservaBienalNacional.findMany({
    where: {
      bienal: "sergipe",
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
  if (direitos.periodosLancamento === 0) {
    return selecao.length === 0 ? null : "O pacote Premium não tem horário para escolher.";
  }
  if (selecao.length !== 1) return "Escolha o dia e o horário do lançamento.";
  const [h] = selecao;
  if (!(DIAS_BIENAL as readonly string[]).includes(h.dia)) return "Escolha um dia entre 4 e 8 de agosto de 2027.";
  if (!horasInicioDoPacote(pacote).includes(h.horaInicio)) return "Escolha um dos horários disponíveis.";
  return null;
}

export type ResultadoReserva = { ok: true } | { ok: false; erro: string };

/** Substitui as reservas do contrato pelas novas, se todos os períodos ainda tiverem vaga. */
export async function reservarHorarios(contratoId: string, pacote: PacoteContrato, selecao: HorarioEscolhido[], expiraEm: Date): Promise<ResultadoReserva> {
  if (selecao.length === 0) {
    await prisma.contratoSergipeReserva.deleteMany({ where: { contratoId } });
    return { ok: true };
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
    const ocupacao = await carregarOcupacao({ ignorarContratoId: contratoId, cliente: tx as unknown as Cliente });

    const periodos = selecao.flatMap((h) => periodosOcupados(pacote, h.horaInicio).map((hora) => ({ dia: h.dia, horaInicio: hora })));
    for (const p of periodos) {
      if ((ocupacao[chaveHorario(p)] ?? 0) >= CAPACIDADE_PERIODO) {
        return { ok: false as const, erro: "O horário escolhido acabou de ser ocupado. Escolha outro horário." };
      }
    }

    await tx.contratoSergipeReserva.deleteMany({ where: { contratoId } });
    await tx.contratoSergipeReserva.createMany({
      data: periodos.map((p) => ({ contratoId, dia: new Date(`${p.dia}T00:00:00Z`), horaInicio: p.horaInicio, status: "reservado", expiraEm })),
    });
    return { ok: true as const };
  });
}

/** Prorroga o prazo das reservas ainda não pagas (usado quando o contrato é assinado). */
export async function prorrogarReservas(contratoId: string, expiraEm: Date) {
  await prisma.contratoSergipeReserva.updateMany({ where: { contratoId, status: "reservado" }, data: { expiraEm } });
}

/**
 * Torna definitivas as reservas do contrato pago. Se o prazo da reserva já tinha vencido e outra
 * pessoa ocupou o período nesse meio tempo, ainda assim confirma (a pessoa pagou) e devolve
 * conflito = true pra a administração resolver no painel.
 */
export async function confirmarReservas(contratoId: string): Promise<{ conflito: boolean }> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
    const proprias = await tx.contratoSergipeReserva.findMany({ where: { contratoId } });
    const ocupacao = await carregarOcupacao({ ignorarContratoId: contratoId, cliente: tx as unknown as Cliente });

    let conflito = false;
    for (const r of proprias) {
      if ((ocupacao[chaveHorario({ dia: diaIso(r.dia), horaInicio: r.horaInicio })] ?? 0) >= CAPACIDADE_PERIODO) conflito = true;
    }
    await tx.contratoSergipeReserva.updateMany({ where: { contratoId }, data: { status: "confirmado", expiraEm: null } });
    return { conflito };
  });
}

/** A hora de início da escolha (o menor período) de cada dia reservado, a partir das reservas gravadas. */
export function horariosDasReservas(reservas: { dia: Date; horaInicio: number }[]): HorarioEscolhido[] {
  const ordenadas = reservas
    .map((r) => ({ dia: diaIso(r.dia), horaInicio: r.horaInicio }))
    .sort((a, b) => a.dia.localeCompare(b.dia) || a.horaInicio - b.horaInicio);
  return ordenadas.slice(0, 1);
}

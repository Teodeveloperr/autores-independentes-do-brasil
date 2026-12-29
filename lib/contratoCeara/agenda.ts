import "server-only";
import { prisma } from "@/lib/db";
import { PLANOS_COM_BIENAL_NACIONAL } from "@/lib/plans";
import { CAPACIDADE_DIA, DIAS_BIENAL, HORA_DIA_INTEIRO, PACOTES, chaveHorario, type HorarioEscolhido, type PacoteContrato } from "./config";

// Agenda da Bienal do Ceará. Não há blocos de horário: o Standard escolhe 3 dias de presença e o Single, 1 dia; o Premium
// não escolhe nada. Cada dia aceita até CAPACIDADE_DIA autores (as 6 horas do dia são definidas pela equipe). Toda escrita
// passa por uma transação com trava (advisory lock) do Postgres: quem tenta ocupar a última vaga ao mesmo tempo é
// atendido um de cada vez, e o último recebe o aviso de dia lotado.

export const LOCK_AGENDA = 7305301;

function diaIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

type Cliente = Pick<typeof prisma, "contratoCearaReserva" | "reservaBienalNacional">;

/** Quantas reservas válidas (confirmadas, ou ainda dentro do prazo) existem em cada dia de presença. */
export async function carregarOcupacao(opcoes: { ignorarContratoId?: string; ignorarAutorId?: string; cliente?: Cliente } = {}): Promise<Record<string, number>> {
  const db = opcoes.cliente ?? prisma;
  const reservas = await db.contratoCearaReserva.findMany({
    where: {
      OR: [{ status: "confirmado" }, { status: "reservado", expiraEm: { gt: new Date() } }],
      ...(opcoes.ignorarContratoId ? { contratoId: { not: opcoes.ignorarContratoId } } : {}),
    },
    select: { dia: true, horaInicio: true },
  });
  // Autores do plano Premium Nacional que escolheram horário nesta bienal também ocupam vaga.
  const doNacional = await db.reservaBienalNacional.findMany({
    where: {
      bienal: "ceara",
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
    return selecao.length === 0 ? null : "O pacote Premium não tem dias para escolher.";
  }
  if (selecao.length !== direitos.diasPresenca || new Set(selecao.map((h) => h.dia)).size !== selecao.length) {
    return direitos.diasPresenca === 1 ? "Escolha 1 dia de presença." : `Escolha ${direitos.diasPresenca} dias diferentes de presença.`;
  }
  for (const h of selecao) {
    if (!diasValidos.includes(h.dia)) return "Escolha dias entre 2 e 11 de abril de 2027.";
    if (h.horaInicio !== HORA_DIA_INTEIRO) return "Escolha os dias de presença de novo.";
  }
  return null;
}

export type ResultadoReserva = { ok: true } | { ok: false; erro: string };

/** Substitui as reservas do contrato pelas novas, se todos os dias ainda tiverem vaga. */
export async function reservarHorarios(contratoId: string, selecao: HorarioEscolhido[], expiraEm: Date): Promise<ResultadoReserva> {
  if (selecao.length === 0) {
    await prisma.contratoCearaReserva.deleteMany({ where: { contratoId } });
    return { ok: true };
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
    const ocupacao = await carregarOcupacao({ ignorarContratoId: contratoId, cliente: tx as unknown as Cliente });
    for (const h of selecao) {
      if ((ocupacao[chaveHorario(h)] ?? 0) >= CAPACIDADE_DIA) {
        return { ok: false as const, erro: "Um dos dias escolhidos acabou de lotar. Escolha outro dia." };
      }
    }
    await tx.contratoCearaReserva.deleteMany({ where: { contratoId } });
    await tx.contratoCearaReserva.createMany({
      data: selecao.map((h) => ({ contratoId, dia: new Date(`${h.dia}T00:00:00Z`), horaInicio: h.horaInicio, status: "reservado", expiraEm })),
    });
    return { ok: true as const };
  });
}

/** Prorroga o prazo das reservas ainda não pagas (usado quando o contrato é assinado). */
export async function prorrogarReservas(contratoId: string, expiraEm: Date) {
  await prisma.contratoCearaReserva.updateMany({ where: { contratoId, status: "reservado" }, data: { expiraEm } });
}

/**
 * Torna definitivas as reservas do contrato pago. Se o prazo da reserva já tinha vencido e outros autores
 * ocuparam as vagas nesse meio tempo, ainda assim confirma (a pessoa pagou) e devolve conflito = true
 * pra a administração resolver no painel.
 */
export async function confirmarReservas(contratoId: string): Promise<{ conflito: boolean }> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
    const proprias = await tx.contratoCearaReserva.findMany({ where: { contratoId } });
    const ocupacao = await carregarOcupacao({ ignorarContratoId: contratoId, cliente: tx as unknown as Cliente });
    const conflito = proprias.some((r) => (ocupacao[chaveHorario({ dia: diaIso(r.dia), horaInicio: r.horaInicio })] ?? 0) >= CAPACIDADE_DIA);
    await tx.contratoCearaReserva.updateMany({ where: { contratoId }, data: { status: "confirmado", expiraEm: null } });
    return { conflito };
  });
}

/** As escolhas da agenda de um contrato, em ordem de data, a partir das reservas gravadas. */
export function horariosDasReservas(reservas: { dia: Date; horaInicio: number }[]): HorarioEscolhido[] {
  return reservas
    .map((r) => ({ dia: diaIso(r.dia), horaInicio: r.horaInicio }))
    .sort((a, b) => a.dia.localeCompare(b.dia) || a.horaInicio - b.horaInicio);
}

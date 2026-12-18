import "server-only";
import { prisma } from "@/lib/db";
import { DIAS_BIENAL, HORA_DIA_INTEIRO, PACOTES, type HorarioEscolhido, type PacoteContrato } from "./config";

// Agenda da Bienal do Ceará. Não há blocos de horário: o Standard escolhe 3 dias de presença e o Single, 1 dia; o Premium
// não escolhe nada. Os dias são gravados com HORA_DIA_INTEIRO e não têm limite de vagas (a equipe organiza o estande e
// define as 6 horas do dia). Por isso não há disputa de vagas, mas a escrita continua numa transação com trava
// (advisory lock) para trocar as reservas do contrato de forma atômica.

const LOCK_AGENDA = 7305301;

function diaIso(d: Date): string {
  return d.toISOString().slice(0, 10);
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

/** Substitui as reservas do contrato pelas novas. */
export async function reservarHorarios(contratoId: string, selecao: HorarioEscolhido[], expiraEm: Date): Promise<ResultadoReserva> {
  if (selecao.length === 0) {
    await prisma.contratoCearaReserva.deleteMany({ where: { contratoId } });
    return { ok: true };
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCK_AGENDA})`);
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

/** Torna definitivas as reservas do contrato pago. Sem limite de vagas, nunca há conflito. */
export async function confirmarReservas(contratoId: string): Promise<{ conflito: boolean }> {
  await prisma.contratoCearaReserva.updateMany({ where: { contratoId }, data: { status: "confirmado", expiraEm: null } });
  return { conflito: false };
}

/** As escolhas da agenda de um contrato, em ordem de data, a partir das reservas gravadas. */
export function horariosDasReservas(reservas: { dia: Date; horaInicio: number }[]): HorarioEscolhido[] {
  return reservas
    .map((r) => ({ dia: diaIso(r.dia), horaInicio: r.horaInicio }))
    .sort((a, b) => a.dia.localeCompare(b.dia) || a.horaInicio - b.horaInicio);
}

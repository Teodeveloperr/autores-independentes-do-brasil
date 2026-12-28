import "server-only";
import { prisma } from "@/lib/db";
import { carregarOcupacao as ocupacaoRio, LOCK_AGENDA as LOCK_RIO } from "@/lib/contrato/agenda";
import { carregarOcupacao as ocupacaoSergipe, LOCK_AGENDA as LOCK_SERGIPE } from "@/lib/contratoSergipe/agenda";
import { carregarOcupacao as ocupacaoPernambuco, LOCK_AGENDA as LOCK_PERNAMBUCO } from "@/lib/contratoPernambuco/agenda";
import { carregarOcupacao as ocupacaoCeara, LOCK_AGENDA as LOCK_CEARA } from "@/lib/contratoCeara/agenda";
import { BIENAIS_NACIONAL, CONFIG_BIENAL, bienalValida, chaveOcupacao, ordenarSlots, type BienalNacionalId, type SlotNacional } from "@/lib/bienalNacional";

// Agenda do direito de participação do plano Autor Premium Nacional. As vagas são as mesmas de cada bienal (contratos,
// Premium+ e Nacional dividem a capacidade), então toda escrita passa pelas MESMAS travas (advisory lock) das agendas de
// cada bienal, sempre na mesma ordem para não travar uma na outra.

const LOCKS: Record<BienalNacionalId, number> = { rio: LOCK_RIO, sergipe: LOCK_SERGIPE, pernambuco: LOCK_PERNAMBUCO, ceara: LOCK_CEARA };

type Opcoes = { ignorarAutorId?: string; cliente?: never };
type OcupacaoFn = (opcoes: { ignorarAutorId?: string; cliente?: never }) => Promise<Record<string, number>>;

function ocupacaoDa(bienal: BienalNacionalId, cliente?: unknown): (o: Opcoes) => Promise<Record<string, number>> {
  const fns: Record<BienalNacionalId, unknown> = { rio: ocupacaoRio, sergipe: ocupacaoSergipe, pernambuco: ocupacaoPernambuco, ceara: ocupacaoCeara };
  const fn = fns[bienal] as OcupacaoFn;
  return (o) => fn({ ...o, ...(cliente ? { cliente } : {}) } as never);
}

function diaIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Vagas já ocupadas em cada horário de cada bienal (sem contar as do próprio autor). */
export async function carregarOcupacaoNacional(ignorarAutorId?: string): Promise<Record<BienalNacionalId, Record<string, number>>> {
  const pares = await Promise.all(BIENAIS_NACIONAL.map(async (b) => [b, await ocupacaoDa(b)({ ignorarAutorId })] as const));
  return Object.fromEntries(pares) as Record<BienalNacionalId, Record<string, number>>;
}

/** Blocos que o autor já tem gravados, em ordem. */
export async function reservasNacionalDoAutor(authorId: string): Promise<SlotNacional[]> {
  const linhas = await prisma.reservaBienalNacional.findMany({ where: { authorId }, select: { bienal: true, dia: true, horaInicio: true } });
  return ordenarSlots(linhas.filter((l) => bienalValida(l.bienal)).map((l) => ({ bienal: l.bienal as BienalNacionalId, dia: diaIso(l.dia), horaInicio: l.horaInicio })));
}

export type ResultadoReservaNacional = { ok: true } | { ok: false; erro: string };

/** Substitui os blocos do autor pelos novos, se todos ainda tiverem vaga. */
export async function gravarReservasNacional(authorId: string, selecao: SlotNacional[]): Promise<ResultadoReservaNacional> {
  const bienais = [...new Set(selecao.map((s) => s.bienal))].sort((a, b) => LOCKS[a] - LOCKS[b]);
  return prisma.$transaction(async (tx) => {
    for (const b of bienais) await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${LOCKS[b]})`);

    const atuais = await tx.reservaBienalNacional.findMany({ where: { authorId }, select: { bienal: true, dia: true, horaInicio: true } });
    const jaMeus = new Set(atuais.map((a) => `${a.bienal}|${diaIso(a.dia)}|${a.horaInicio}`));

    for (const b of bienais) {
      const ocupacao = await ocupacaoDa(b, tx)({ ignorarAutorId: authorId });
      for (const s of selecao.filter((x) => x.bienal === b)) {
        // Um bloco que o autor já tinha continua dele, mesmo que a bienal tenha lotado depois.
        if (jaMeus.has(`${s.bienal}|${s.dia}|${s.horaInicio}`)) continue;
        if ((ocupacao[chaveOcupacao(b, s.dia, s.horaInicio)] ?? 0) >= CONFIG_BIENAL[b].capacidade) {
          return { ok: false as const, erro: "Um dos horários escolhidos acabou de ser ocupado. Escolha outro horário." };
        }
      }
    }

    await tx.reservaBienalNacional.deleteMany({ where: { authorId } });
    await tx.reservaBienalNacional.createMany({
      data: selecao.map((s) => ({ authorId, bienal: s.bienal, dia: new Date(`${s.dia}T00:00:00Z`), horaInicio: s.horaInicio })),
    });
    return { ok: true as const };
  });
}

export async function removerReservasNacional(authorId: string) {
  await prisma.reservaBienalNacional.deleteMany({ where: { authorId } });
}

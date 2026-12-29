"use server";

import { revalidatePath } from "next/cache";
import { requireAuthor } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";
import { PLANO_PREMIUM_PLUS, premiumPlusPodeEscolher } from "@/lib/contrato/config";
import { removerHorarioPremiumPlus, reservarHorarioPremiumPlus, validarHorarioPremiumPlus } from "@/lib/contrato/agenda";
import { temBienalNacional } from "@/lib/plans";
import { bienalAbertaParaTroca, bienalValida, validarEscolhaNacional, type SlotNacional } from "@/lib/bienalNacional";
import { gravarReservasNacional, removerReservasNacional, reservasNacionalDoAutor } from "@/lib/bienalNacionalAgenda";
import { validadePlanoNacional } from "@/lib/bienalNacionalPlano";

// Horário de balcão (2h) na Bienal Rio 2027 a que o plano Premium+ dá direito. O servidor confere
// plano, prazo, dia, hora e vaga: nada do que vem do navegador é confiado.

export async function escolherHorarioBienal(dia: string, horaInicio: number): Promise<{ error?: string }> {
  const author = await requireAuthor();
  if (author.plano !== PLANO_PREMIUM_PLUS) return { error: "Este benefício é exclusivo do plano Premium+." };
  if (!premiumPlusPodeEscolher()) return { error: "O prazo para escolher ou trocar o horário já passou. Fale com a administração." };

  const permitido = await checkRateLimit(`bienal-horario:${author.id}`, 30, 10);
  if (!permitido) return { error: "Muitas tentativas. Aguarde alguns minutos." };

  const erro = validarHorarioPremiumPlus(dia, horaInicio);
  if (erro) return { error: erro };

  const resultado = await reservarHorarioPremiumPlus(author.id, dia, horaInicio);
  if (!resultado.ok) return { error: resultado.erro };
  revalidatePath("/painel");
  return {};
}

export async function removerHorarioBienal(): Promise<{ error?: string }> {
  const author = await requireAuthor();
  if (!premiumPlusPodeEscolher()) return { error: "O prazo para trocar o horário já passou. Fale com a administração." };
  await removerHorarioPremiumPlus(author.id);
  revalidatePath("/painel");
  return {};
}

// Participação em bienais do plano Autor Premium Nacional: 1 bienal (4h) ou 2 bienais (2h em cada). O servidor confere
// plano, prazo de cada bienal, dia, hora e vaga: nada do que vem do navegador é confiado.

export async function salvarEscolhaBienalNacional(selecao: SlotNacional[]): Promise<{ error?: string }> {
  const author = await requireAuthor();
  if (!temBienalNacional(author.plano) || author.status !== "ativo") return { error: "Este benefício é exclusivo dos planos Autor Premium Nacional, Premium+ Nacional e Editora Premium." };

  const permitido = await checkRateLimit(`bienal-nacional:${author.id}`, 30, 10);
  if (!permitido) return { error: "Muitas tentativas. Aguarde alguns minutos." };

  if (!Array.isArray(selecao) || selecao.length > 16) return { error: "Escolha inválida." };
  const limpa: SlotNacional[] = [];
  for (const s of selecao) {
    if (!s || typeof s.bienal !== "string" || !bienalValida(s.bienal) || typeof s.dia !== "string" || !Number.isInteger(s.horaInicio)) return { error: "Escolha inválida." };
    limpa.push({ bienal: s.bienal, dia: s.dia, horaInicio: s.horaInicio });
  }

  const existentes = await reservasNacionalDoAutor(author.id);
  const erro = validarEscolhaNacional(limpa, { validoAte: validadePlanoNacional(author), existentes, plano: author.plano });
  if (erro) return { error: erro };

  const resultado = await gravarReservasNacional(author.id, limpa);
  if (!resultado.ok) return { error: resultado.erro };
  revalidatePath("/painel");
  return {};
}

export async function removerEscolhaBienalNacional(): Promise<{ error?: string }> {
  const author = await requireAuthor();
  if (!temBienalNacional(author.plano)) return { error: "Este benefício é exclusivo dos planos Autor Premium Nacional, Premium+ Nacional e Editora Premium." };
  // Só libera o que ainda está dentro do prazo; as bienais que já passaram do prazo ficam com a administração.
  const atuais = await reservasNacionalDoAutor(author.id);
  if (atuais.some((s) => !bienalAbertaParaTroca(s.bienal))) {
    return { error: "O prazo de uma das bienais já passou. Para liberar a vaga, fale com a administração." };
  }
  await removerReservasNacional(author.id);
  revalidatePath("/painel");
  return {};
}

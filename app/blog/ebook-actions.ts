"use server";

import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { EBOOK_GUIA, limparRespostasExtras, perfilTemGrupo, respostasDoDetalhe, validarLeadEbook, type DadosLeadEbook, type RespostasExtrasLead } from "@/lib/ebookLead";
import { chaveDoComplemento, leadDaChave, linkDownloadEbook } from "@/lib/ebookLeadLinks";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { verificarTurnstile } from "@/lib/turnstile";

/**
 * Link do grupo de WhatsApp do coletivo (variável GRUPO_COLETIVO_URL, só no servidor: nunca vai no código da página).
 * Só no desenvolvimento, sem a variável, devolve um endereço de exemplo para dar para ver a tela.
 */
function linkDoGrupo(): string | null {
  const url = process.env.GRUPO_COLETIVO_URL?.trim();
  if (url && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+/.test(url)) return url;
  if (process.env.NODE_ENV !== "production") return "https://chat.whatsapp.com/LINK-DE-EXEMPLO";
  return null;
}

export type ResultadoPedidoEbook = {
  error?: string;
  /** Link (com validade) para baixar o e-book. */
  url?: string;
  /** Link do grupo do coletivo: só para autores e profissionais do livro. */
  grupoUrl?: string;
  /** O perfil tem direito ao grupo, mas o link ainda não foi configurado no servidor. */
  grupoIndisponivel?: boolean;
  /** Autoriza a segunda tela (perguntas opcionais) a atualizar este cadastro. */
  chave?: string;
};

/**
 * Cadastro do pop-up da home: guarda o lead com o perfil, devolve o link para baixar o e-book e, para autores e profissionais do
 * livro, o link do grupo do coletivo. Leitor/outro recebe só o e-book.
 */
export async function pedirEbookGuia(dados: DadosLeadEbook, turnstileToken: string | null, origem: string): Promise<ResultadoPedidoEbook> {
  const erro = validarLeadEbook(dados);
  if (erro) return { error: erro };

  if (!(await verificarTurnstile(turnstileToken))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }

  const email = String(dados.email).trim().toLowerCase();
  const permitido =
    (await checkRateLimit(`ebook-lead-ip:${await getClientIp()}`, 10, 60)) &&
    (await checkRateLimit(`ebook-lead-email:${email}`, 6, 24 * 60));
  if (!permitido) return { error: "Muitos pedidos em pouco tempo. Aguarde um pouco e tente de novo." };

  const comGrupo = perfilTemGrupo(dados.perfil);
  const grupoUrl = comGrupo ? linkDoGrupo() : null;
  if (comGrupo && !grupoUrl) console.error("[ebook-lead] GRUPO_COLETIVO_URL não está configurada: autor ficou sem o link do grupo.");

  const limpo = { nome: dados.nome.trim(), whatsapp: dados.whatsapp.trim().slice(0, 30), perfil: dados.perfil };
  const origemLimpa = String(origem ?? "").slice(0, 120) || null;
  const agora = new Date();
  const doDetalhe = respostasDoDetalhe(dados.perfil, dados.detalhe);
  let lead;
  try {
    // Quem pede de novo mantém as respostas anteriores; só entram por cima os dados novos do primeiro passo.
    const antigo = await prisma.leadEbook.findUnique({ where: { email_ebook: { email, ebook: EBOOK_GUIA.slug } }, select: { respostas: true } });
    const base = antigo?.respostas && typeof antigo.respostas === "object" && !Array.isArray(antigo.respostas) ? (antigo.respostas as Record<string, unknown>) : {};
    const respostas = { ...base, ...doDetalhe } as Prisma.InputJsonValue;
    const temRespostas = Object.keys(respostas as object).length > 0;
    lead = await prisma.leadEbook.upsert({
      where: { email_ebook: { email, ebook: EBOOK_GUIA.slug } },
      create: { ebook: EBOOK_GUIA.slug, email, ...limpo, origem: origemLimpa, grupoLiberadoEm: grupoUrl ? agora : null, ...(temRespostas ? { respostas } : {}) },
      update: { ...limpo, origem: origemLimpa, downloads: { increment: 1 }, ultimoPedidoEm: agora, ...(grupoUrl ? { grupoLiberadoEm: agora } : {}), ...(temRespostas ? { respostas } : {}) },
      select: { id: true },
    });
  } catch (err) {
    console.error("[ebook-lead] Falha ao registrar o lead:", err);
    return { error: "Não conseguimos registrar o seu pedido agora. Tente de novo em alguns minutos." };
  }

  return {
    url: linkDownloadEbook(EBOOK_GUIA.slug),
    ...(grupoUrl ? { grupoUrl } : {}),
    ...(comGrupo && !grupoUrl ? { grupoIndisponivel: true } : {}),
    chave: chaveDoComplemento(lead.id),
  };
}

/**
 * Segunda tela do pop-up (opcional): guarda as respostas que ajudam o coletivo a conhecer a pessoa. Só aceita valores das
 * listas de lib/ebookLead.ts; precisa da chave que o servidor entregou junto com o download.
 */
export async function complementarLeadEbook(chave: string, extras: RespostasExtrasLead): Promise<{ error?: string; ok?: boolean }> {
  const leadId = leadDaChave(chave);
  if (!leadId) return { error: "Esta janela expirou. Se quiser nos contar mais, peça o e-book de novo." };
  if (!(await checkRateLimit(`ebook-lead-extras:${leadId}`, 5, 60))) return { error: "Muitas tentativas. Aguarde um pouco." };

  const limpo = limparRespostasExtras(extras);
  try {
    // Junta com o que a primeira tela já guardou (títulos dos livros, área), que a segunda tela não pode apagar.
    const atual = await prisma.leadEbook.findUnique({ where: { id: leadId }, select: { respostas: true } });
    const base = atual?.respostas && typeof atual.respostas === "object" && !Array.isArray(atual.respostas) ? (atual.respostas as Record<string, unknown>) : {};
    const semDetalhe: Record<string, unknown> = { ...limpo };
    delete semDetalhe.titulos;
    delete semDetalhe.areaOutro;
    const juntas = { ...semDetalhe,...(base.titulos ? { titulos: base.titulos } : {}), ...(base.areaOutro ? { areaOutro: base.areaOutro } : {}) };
    await prisma.leadEbook.update({
      where: { id: leadId },
      data: { uf: limpo.uf ?? null, instagram: limpo.instagram ?? null, respostas: juntas as Prisma.InputJsonValue },
    });
  } catch (err) {
    console.error("[ebook-lead] Falha ao guardar as respostas opcionais:", err);
    return { error: "Não conseguimos guardar as respostas agora. Você já pode usar o e-book normalmente." };
  }
  return { ok: true };
}

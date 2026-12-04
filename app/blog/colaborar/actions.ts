"use server";

import { prisma } from "@/lib/db";
import { CATEGORIAS_BLOG } from "@/lib/adminOptions";
import { ENDERECO_IMAGEM_COLABORADOR, manterSoImagensEnviadas, validarArtigoColaborador, type DadosArtigoColaborador } from "@/lib/blogColaborador";
import { conviteArtigoValido } from "@/lib/conviteArtigo";
import { sendArtigoColaboradorAvisoEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { verificarTurnstile } from "@/lib/turnstile";

/**
 * Envio de um artigo por um colaborador (convite sem conta). O artigo entra "pendente" e só vai ao blog quando o admin
 * aprovar. O convite gasta um envio de forma atômica, para o mesmo link não valer além do limite.
 */
export async function enviarArtigoColaborador(
  token: string,
  dados: DadosArtigoColaborador,
  turnstileToken: string | null
): Promise<{ error?: string; ok?: boolean }> {
  const erro = validarArtigoColaborador(dados, CATEGORIAS_BLOG);
  if (erro) return { error: erro };

  const convite = await conviteArtigoValido(token);
  if (!convite) return { error: "Este convite não vale mais. Peça um novo link ao Coletivo." };

  if (!(await verificarTurnstile(turnstileToken))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }
  const permitido = await checkRateLimit(`blog-colab-ip:${await getClientIp()}`, 6, 60);
  if (!permitido) return { error: "Muitos envios em pouco tempo. Aguarde um pouco e tente de novo." };

  // Só aceita capa que veio do envio deste fluxo (pasta blog-colaboradores/ do armazenamento público do site).
  const capaUrl = String(dados.capaUrl ?? "").trim();
  if (capaUrl && !ENDERECO_IMAGEM_COLABORADOR.test(capaUrl)) {
    return { error: "A imagem de capa não é válida. Envie de novo." };
  }

  // Gasta um envio do convite só se ainda houver (duas pessoas ao mesmo tempo não passam do limite).
  const gasto = await prisma.$executeRaw`UPDATE "ConviteArtigo" SET "usos" = "usos" + 1 WHERE "id" = ${convite.id} AND "usos" < "usosMax" AND "expiraEm" > NOW()`;
  if (gasto === 0) return { error: "Este convite não vale mais. Peça um novo link ao Coletivo." };

  const titulo = dados.titulo.trim();
  const nome = dados.nome.trim();
  try {
    await prisma.article.create({
      data: {
        titulo,
        resumo: dados.resumo.trim(),
        conteudo: manterSoImagensEnviadas(dados.conteudo.trim()),
        categoria: dados.categoria,
        autorNome: nome,
        capaUrl: capaUrl || null,
        status: "pendente",
        colaborador: true,
        colaboradorEmail: dados.email.trim().toLowerCase(),
      },
    });
  } catch (err) {
    console.error("[blog-colaborador] Falha ao guardar o artigo:", err);
    // Devolve o envio gasto, para a pessoa poder tentar de novo com o mesmo link.
    await prisma.conviteArtigo.update({ where: { id: convite.id }, data: { usos: { decrement: 1 } } }).catch(() => undefined);
    return { error: "Não conseguimos guardar o seu artigo agora. Tente de novo em alguns minutos." };
  }

  // Aviso ao admin: se falhar, o artigo já está guardado e aparece no painel mesmo assim.
  await sendArtigoColaboradorAvisoEmail({ titulo, nome, email: dados.email.trim() }).catch((err) =>
    console.error("[blog-colaborador] Falha ao avisar o admin:", err)
  );
  return { ok: true };
}

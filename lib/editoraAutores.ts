import "server-only";
import { prisma } from "@/lib/db";
import { PLANOS_EDITORA } from "@/lib/plans";

// Status do perfil de um autor de editora enquanto o plano da editora está vencido: some do site,
// mas nada é apagado. Quando a editora renova, o perfil volta para "ativo".
export const STATUS_EDITORA_INATIVA = "editora_inativa";

/** Liga ou desliga os perfis dos autores de UMA editora, conforme o plano dela esteja valendo. */
export async function sincronizarAutoresDaEditora(editoraId: string, planoValendo: boolean): Promise<void> {
  if (planoValendo) {
    await prisma.author.updateMany({ where: { editoraId, status: STATUS_EDITORA_INATIVA }, data: { status: "ativo" } });
  } else {
    await prisma.author.updateMany({ where: { editoraId, status: "ativo" }, data: { status: STATUS_EDITORA_INATIVA } });
  }
}

/** Tira do ar os autores de toda editora cujo plano venceu (ou cuja conta não está ativa). Usado pelo cron diário. */
/** Livros cadastrados pela editora: os dela mais os dos autores dela. */
export async function contarLivrosDaEditora(editoraId: string): Promise<number> {
  return prisma.book.count({ where: { OR: [{ authorId: editoraId }, { author: { editoraId } }] } });
}

export const MSG_LIMITE_LIVROS_EDITORA = (limite: number) => `A Editora Premium aceita até ${limite} livros cadastrados (somando os da editora e os dos autores dela).`;

export async function ocultarAutoresDeEditorasVencidas(): Promise<number> {
  const r = await prisma.author.updateMany({
    where: {
      status: "ativo",
      editora: { is: { OR: [{ plano: { notIn: PLANOS_EDITORA } }, { status: { not: "ativo" } }] } },
    },
    data: { status: STATUS_EDITORA_INATIVA },
  });
  return r.count;
}

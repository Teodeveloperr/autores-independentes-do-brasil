import { podeVenderLivros } from "@/lib/plans";

/**
 * Quem recebe a venda de um livro. Autor comum: ele mesmo. Autor cadastrado por uma editora: a própria editora, que precisa estar
 * ativa no plano Editora Premium; o livro precisa ter preço. A Editora Parceira só divulga. Calculado sempre no servidor.
 */
export type LivroComAutor = { precoCentavos: number; authorId: string; author: { id: string; status: string; plano: string; editoraId: string | null; editora: { id: string; nome: string; status: string; plano: string } | null } };
export function vendedorDoLivro(book: LivroComAutor): { id: string; nome: string | null; ok: boolean } {
  const { author } = book;
  if (!author.editoraId) return { id: author.id, nome: null, ok: author.status === "ativo" && podeVenderLivros(author.plano) };
  const editora = author.editora;
  const ok = !!editora && editora.status === "ativo" && author.status === "ativo" && podeVenderLivros(editora.plano) && book.precoCentavos > 0;
  return { id: editora?.id ?? author.editoraId, nome: editora?.nome ?? null, ok };
}

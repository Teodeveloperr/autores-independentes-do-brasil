"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuthor } from "@/lib/auth";
import {
  PLANO_AUTOR_EDITORA,
  BIO_MAX_AUTOR_EDITORA,
  FOTOS_MAX_AUTOR_EDITORA,
  EVENTOS_MAX_AUTOR_EDITORA,
  LIVROS_MAX_AUTOR_EDITORA,
  LIVROS_MAX_EDITORA_PREMIUM,
  PLANO_EDITORA_PREMIUM,
  limiteAutoresEditora,
} from "@/lib/plans";
import { contarLivrosDaEditora, MSG_LIMITE_LIVROS_EDITORA } from "@/lib/editoraAutores";
import { GENEROS } from "@/lib/genres";
import { MESES_EVENTO } from "@/lib/painelOptions";
import { textoSchema, intSchema, primeiroErroZod } from "@/lib/validation";
import { validarImagemEnviada } from "@/lib/uploadValidation";
import { garantirSlug } from "@/lib/autorSlug";
import { centavosFromInput } from "@/lib/format";
import { podeVenderLivros } from "@/lib/plans";

type Resultado = { error?: string };

const MSG_SEM_PLANO = "Este recurso é exclusivo da Editora Parceira com o plano ativo.";

/** A editora logada, se o plano dela permite cadastrar autores. */
async function editoraLogada() {
  const editora = await requireAuthor();
  const limite = limiteAutoresEditora(editora.plano);
  if (limite === 0 || editora.status !== "ativo") return null;
  return { id: editora.id, limite, plano: editora.plano };
}

/** O autor só é acessível se pertencer à editora logada. */
async function autorDaEditora(editoraId: string, autorId: string) {
  return prisma.author.findFirst({ where: { id: autorId, editoraId }, select: { id: true, slug: true, fotoUrl: true } });
}

function atualizarTelas(slug?: string | null) {
  revalidatePath("/painel");
  revalidatePath("/autores");
  if (slug) revalidatePath(`/autor/${slug}`);
}

const perfilSchema = z.object({
  nome: textoSchema(120),
  bio: textoSchema(BIO_MAX_AUTOR_EDITORA, false),
});

export async function criarAutorEditora(formData: FormData): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };

  const parsed = perfilSchema.safeParse({ nome: formData.get("nome") ?? "", bio: formData.get("bio") ?? "" });
  if (!parsed.success) return { error: primeiroErroZod(parsed.error) };

  const fotoUrl = ((formData.get("fotoUrl") as string) || "").trim();
  if (fotoUrl) {
    const imagem = await validarImagemEnviada(fotoUrl);
    if (!imagem.ok) return { error: imagem.erro };
  }

  const total = await prisma.author.count({ where: { editoraId: editora.id } });
  if (total >= editora.limite) return { error: `Sua editora já cadastrou o máximo de ${editora.limite} autores.` };

  const criado = await prisma.author.create({
    data: {
      nome: parsed.data.nome,
      // E-mail interno fictício (a coluna é obrigatória e única): este perfil não tem login nem recebe e-mails.
      email: `editora-${randomUUID()}@editora.invalid`,
      generos: [],
      bio: parsed.data.bio || null,
      fotoUrl: fotoUrl || null,
      anoEntrada: new Date().getFullYear(),
      plano: PLANO_AUTOR_EDITORA,
      status: "ativo",
      editoraId: editora.id,
    },
    select: { id: true },
  });
  const slug = await garantirSlug(criado.id);

  atualizarTelas(slug);
  return {};
}

export async function salvarAutorEditora(autorId: string, formData: FormData): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  const parsed = perfilSchema.safeParse({ nome: formData.get("nome") ?? "", bio: formData.get("bio") ?? "" });
  if (!parsed.success) return { error: primeiroErroZod(parsed.error) };

  // Só confere a imagem se a foto foi trocada agora.
  const fotoNova = ((formData.get("fotoUrl") as string) || "").trim();
  if (fotoNova && fotoNova !== (autor.fotoUrl ?? "")) {
    const imagem = await validarImagemEnviada(fotoNova);
    if (!imagem.ok) return { error: imagem.erro };
  }

  await prisma.author.update({
    where: { id: autor.id },
    data: { nome: parsed.data.nome, bio: parsed.data.bio || null, fotoUrl: fotoNova || autor.fotoUrl },
  });

  atualizarTelas(autor.slug);
  return {};
}

export async function removerAutorEditora(autorId: string): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  // As fotos e os eventos do autor saem junto (exclusão em cascata).
  await prisma.author.delete({ where: { id: autor.id } });
  atualizarTelas(autor.slug);
  return {};
}

export async function adicionarFotoAutorEditora(autorId: string, formData: FormData): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  const url = ((formData.get("url") as string) || "").trim();
  if (!url) return { error: "Envie uma foto antes de adicionar." };
  const titulo = textoSchema(120, false).safeParse(formData.get("titulo") ?? "");
  if (!titulo.success) return { error: primeiroErroZod(titulo.error) };

  const imagem = await validarImagemEnviada(url);
  if (!imagem.ok) return { error: imagem.erro };

  const total = await prisma.authorPhoto.count({ where: { authorId: autor.id } });
  if (total >= FOTOS_MAX_AUTOR_EDITORA) return { error: `A galeria aceita até ${FOTOS_MAX_AUTOR_EDITORA} fotos.` };

  await prisma.authorPhoto.create({ data: { authorId: autor.id, titulo: titulo.data || "Foto", categoria: "Eventos Culturais", url } });
  atualizarTelas(autor.slug);
  return {};
}

export async function removerFotoAutorEditora(autorId: string, fotoId: string): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  await prisma.authorPhoto.deleteMany({ where: { id: fotoId, authorId: autor.id } });
  atualizarTelas(autor.slug);
  return {};
}

const livroSchema = z.object({
  titulo: textoSchema(200),
  genero: z.enum(GENEROS as [string, ...string[]]),
  descricao: textoSchema(3000, false),
});

function inteiroPositivoOuNull(valor: FormDataEntryValue | null): number | null {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/**
 * Cadastra um livro do autor da editora. Editora Parceira: só divulgação (sem preço nem estoque, nunca vai ao carrinho).
 * Editora Premium: o livro tem preço e estoque e é vendido pela plataforma; a venda cai na conta da editora.
 */
export async function adicionarLivroAutorEditora(autorId: string, formData: FormData): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  const parsed = livroSchema.safeParse({
    titulo: formData.get("titulo") ?? "",
    genero: formData.get("genero") ?? "",
    descricao: formData.get("descricao") ?? "",
  });
  if (!parsed.success) return { error: primeiroErroZod(parsed.error) };

  const capaUrl = ((formData.get("capaUrl") as string) || "").trim();
  if (capaUrl) {
    const imagem = await validarImagemEnviada(capaUrl);
    if (!imagem.ok) return { error: imagem.erro };
  }

  if (editora.plano === PLANO_EDITORA_PREMIUM && (await contarLivrosDaEditora(editora.id)) >= LIVROS_MAX_EDITORA_PREMIUM) {
    return { error: MSG_LIMITE_LIVROS_EDITORA(LIVROS_MAX_EDITORA_PREMIUM) };
  }
  // Só a Editora Premium vende: preço e quantidade em estoque são obrigatórios para ela e ignorados para a Parceira.
  const vende = podeVenderLivros(editora.plano);
  let precoCentavos = 0;
  let estoque = 0;
  if (vende) {
    precoCentavos = Math.max(0, centavosFromInput(String(formData.get("preco") ?? "")));
    estoque = Math.floor(Number(formData.get("estoque")));
    if (precoCentavos < 100) return { error: "Informe o preço do livro (mínimo R$ 1,00)." };
    if (!Number.isFinite(estoque) || estoque < 1 || estoque > 100000) return { error: "Informe a quantidade em estoque (de 1 a 100000)." };
  }
  const total = await prisma.book.count({ where: { authorId: autor.id } });
  if (total >= LIVROS_MAX_AUTOR_EDITORA) return { error: `Cada autor aceita até ${LIVROS_MAX_AUTOR_EDITORA} livros.` };

  await prisma.book.create({
    data: {
      authorId: autor.id,
      titulo: parsed.data.titulo,
      genero: parsed.data.genero,
      descricao: parsed.data.descricao || null,
      precoCentavos,
      estoque,
      formato: "fisico",
      capaUrl: capaUrl || null,
      capaLargura: capaUrl ? inteiroPositivoOuNull(formData.get("capaLargura")) : null,
      capaAltura: capaUrl ? inteiroPositivoOuNull(formData.get("capaAltura")) : null,
    },
  });
  atualizarTelas(autor.slug);
  revalidatePath("/livros");
  return {};
}

export async function removerLivroAutorEditora(autorId: string, livroId: string): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  await prisma.book.deleteMany({ where: { id: livroId, authorId: autor.id } });
  atualizarTelas(autor.slug);
  revalidatePath("/livros");
  return {};
}

const anoAtual = new Date().getFullYear();
const eventoSchema = z.object({
  nome: textoSchema(120),
  diaInicio: intSchema(1, 31),
  mes: z.enum(MESES_EVENTO),
  ano: intSchema(anoAtual, anoAtual + 5),
  local: textoSchema(200),
});

export async function adicionarEventoAutorEditora(autorId: string, formData: FormData): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  const parsed = eventoSchema.safeParse({
    nome: formData.get("nome") ?? "",
    diaInicio: formData.get("diaInicio") ?? "",
    mes: formData.get("mes") ?? "",
    ano: formData.get("ano") ?? String(anoAtual),
    local: formData.get("local") ?? "",
  });
  if (!parsed.success) return { error: primeiroErroZod(parsed.error) };

  const total = await prisma.authorEvent.count({ where: { authorId: autor.id } });
  if (total >= EVENTOS_MAX_AUTOR_EDITORA) return { error: `A agenda aceita até ${EVENTOS_MAX_AUTOR_EDITORA} eventos.` };

  await prisma.authorEvent.create({ data: { authorId: autor.id, ...parsed.data, status: "Confirmado" } });
  atualizarTelas(autor.slug);
  return {};
}

export async function removerEventoAutorEditora(autorId: string, eventoId: string): Promise<Resultado> {
  const editora = await editoraLogada();
  if (!editora) return { error: MSG_SEM_PLANO };
  const autor = await autorDaEditora(editora.id, autorId);
  if (!autor) return { error: "Autor não encontrado." };

  await prisma.authorEvent.deleteMany({ where: { id: eventoId, authorId: autor.id } });
  atualizarTelas(autor.slug);
  return {};
}

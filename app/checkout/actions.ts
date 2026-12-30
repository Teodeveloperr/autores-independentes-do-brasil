"use server";

import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { criarOuBuscarCliente, criarCobranca } from "@/lib/asaas";
import { validarCpf } from "@/lib/cpf";
import { vendedorDoLivro } from "@/lib/vendaEditora";
import { precoComDescontoCentavos } from "@/lib/desconto";
import { emailSchema } from "@/lib/validation";
import { ehEbook } from "@/lib/ebook";
import { normalizarEmail } from "@/lib/leitorAcesso";

// Frete por autor (Correios, Registro Módico): R$12 pelo 1º livro + R$6 por livro
// adicional do mesmo autor no carrinho.
const FRETE_BASE_CENTAVOS = 1200;
const FRETE_ADICIONAL_CENTAVOS = 600;

function calcularFreteCentavos(quantidadeLivros: number): number {
  return FRETE_BASE_CENTAVOS + FRETE_ADICIONAL_CENTAVOS * (quantidadeLivros - 1);
}

export type CheckoutItem = {
  bookId: string;
  authorId: string;
  titulo: string;
  precoCentavos: number;
  quantidade: number;
};

export type CheckoutComprador = {
  nome: string;
  email: string;
  telefone: string;
  cpf: string;
};

export type CheckoutEndereco = {
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
};

export type FreteAutor = {
  authorId: string;
  autorNome: string;
  disponivel: boolean;
  precoCentavos: number;
  servico: string | null;
  prazoDias: number | null;
};

export async function calcularFreteCarrinho(items: CheckoutItem[], cepDestino: string): Promise<FreteAutor[]> {
  const cepLimpo = cepDestino.replace(/\D/g, "");
  if (cepLimpo.length !== 8 || items.length === 0) return [];

  // E-book não tem frete: só entram na conta os livros físicos (o formato vem do banco, nunca do cliente).
  // O frete é por vendedor: os livros dos autores de uma editora entram na conta da editora.
  const livros = await prisma.book.findMany({
    where: { id: { in: items.map((i) => i.bookId) } },
    select: { id: true, formato: true, author: { select: { id: true, nome: true, editoraId: true, editora: { select: { id: true, nome: true } } } } },
  });
  const fisicos = items.filter((i) => !ehEbook(livros.find((l) => l.id === i.bookId)?.formato));
  if (fisicos.length === 0) return [];

  const vendedorDoItem = (bookId: string) => {
    const a = livros.find((l) => l.id === bookId)?.author;
    return { id: a?.editora?.id ?? a?.id ?? "", nome: a?.editora?.nome ?? a?.nome ?? "" };
  };
  const vendedores = new Map<string, string>();
  for (const i of fisicos) {
    const v = vendedorDoItem(i.bookId);
    if (v.id) vendedores.set(v.id, v.nome);
  }

  return [...vendedores.entries()].map(([authorId, nome]) => {
    const quantidadeLivros = fisicos
      .filter((i) => vendedorDoItem(i.bookId).id === authorId)
      .reduce((sum, i) => sum + Math.max(1, Math.floor(i.quantidade) || 1), 0);
    return {
      authorId,
      autorNome: nome,
      disponivel: true,
      precoCentavos: calcularFreteCentavos(quantidadeLivros),
      servico: "Correios — Registro Módico",
      prazoDias: null,
    };
  });
}

export type CriarPedidoResult = { invoiceUrl: string } | { error: string };

export async function criarPedido(
  items: CheckoutItem[],
  comprador: CheckoutComprador,
  endereco: CheckoutEndereco
): Promise<CriarPedidoResult> {
  // Erros lançados com throw numa Server Action são redigidos pelo Next.js em produção
  // (a mensagem some, só sobra um digest genérico) — por isso essa função sempre retorna
  // { error } em vez de lançar.
  if (items.length === 0) {
    return { error: "Carrinho vazio." };
  }
  if (!comprador.nome.trim() || !comprador.email.trim()) {
    return { error: "Nome e e-mail são obrigatórios." };
  }
  const emailValido = emailSchema.safeParse(comprador.email);
  if (!emailValido.success) {
    return { error: "Informe um e-mail válido." };
  }
  if (!validarCpf(comprador.cpf)) {
    return { error: "CPF inválido." };
  }

  // Nunca confiar em preço/vendedor/título/formato vindos do cliente (o carrinho vive no
  // localStorage e pode ser adulterado) — busca cada livro de verdade no banco e usa só
  // esses dados pra montar o pedido e a cobrança. Do cliente, só aceitamos bookId e quantidade.
  const bookIds = [...new Set(items.map((i) => i.bookId))];
  const books = await prisma.book.findMany({
    where: { id: { in: bookIds } },
    include: { author: { include: { editora: true } } },
  });

  // O endereço só é exigido se houver pelo menos um livro físico no carrinho.
  const temFisico = bookIds.some((id) => !ehEbook(books.find((b) => b.id === id)?.formato));
  if (
    temFisico &&
    (!endereco.cep.trim() ||
      !endereco.rua.trim() ||
      !endereco.numero.trim() ||
      !endereco.bairro.trim() ||
      !endereco.cidade.trim() ||
      !endereco.uf.trim())
  ) {
    return { error: "Endereço de entrega incompleto." };
  }

  // Quem já tem o e-book na estante não paga duas vezes pelo mesmo livro.
  const ebooksDoCarrinho = bookIds.filter((id) => ehEbook(books.find((b) => b.id === id)?.formato));
  if (ebooksDoCarrinho.length > 0) {
    const jaTem = await prisma.acessoEbook.findFirst({
      where: { bookId: { in: ebooksDoCarrinho }, revogadoEm: null, leitor: { email: normalizarEmail(comprador.email) } },
      select: { book: { select: { titulo: true } } },
    });
    if (jaTem) {
      return { error: `Você já tem o e-book "${jaTem.book.titulo}" na sua estante. Entre em Minha estante para ler.` };
    }
  }

  const grupoPedidoId = crypto.randomUUID();
  const freteJaAplicado = new Set<string>();

  // O frete é por autor e só conta livros físicos.
  const quantidadePorAutor = new Map<string, number>();
  for (const item of items) {
    const livro = books.find((b) => b.id === item.bookId);
    if (!livro || ehEbook(livro.formato)) continue;
    const quantidade = Math.max(1, Math.floor(item.quantidade) || 1);
    const vendedorId = vendedorDoLivro(livro).id;
    quantidadePorAutor.set(vendedorId, (quantidadePorAutor.get(vendedorId) ?? 0) + quantidade);
  }

  const idsJaMontados = new Set<string>();
  let rows;
  try {
    rows = items.flatMap((item) => {
      const book = books.find((b) => b.id === item.bookId);
      if (!book) {
        throw new Error("Um dos livros do carrinho não foi encontrado.");
      }
      const vendedor = vendedorDoLivro(book);
      if (!vendedor.ok) {
        throw new Error(`"${book.titulo}" não está disponível para venda no momento.`);
      }

      const ebook = ehEbook(book.formato);
      if (ebook && book.ebookStatus !== "pronto") {
        throw new Error(`O e-book "${book.titulo}" ainda não está disponível para venda.`);
      }
      // O mesmo e-book não entra duas vezes no mesmo pedido (a quantidade dele é sempre 1).
      if (ebook) {
        if (idsJaMontados.has(book.id)) return [];
        idsJaMontados.add(book.id);
      }

      const quantidade = ebook ? 1 : Math.max(1, Math.floor(item.quantidade) || 1);
      const precoUnitarioCentavos = precoComDescontoCentavos(book.precoCentavos, book.descontoPercentual);

      const aplicarFrete = !ebook && !freteJaAplicado.has(vendedor.id);
      if (aplicarFrete) freteJaAplicado.add(vendedor.id);

      return [
        {
          authorId: vendedor.id,
          bookId: book.id,
          livro: book.titulo,
          formato: ebook ? "ebook" : "fisico",
          comprador: comprador.nome.trim(),
          compradorEmail: comprador.email.trim(),
          compradorTelefone: comprador.telefone.trim() || null,
          compradorCpf: comprador.cpf.replace(/\D/g, ""),
          // E-book não é enviado: o endereço do comprador não é guardado nessas linhas.
          compradorCep: ebook ? null : endereco.cep.trim(),
          compradorRua: ebook ? null : endereco.rua.trim(),
          compradorNumero: ebook ? null : endereco.numero.trim(),
          compradorComplemento: ebook ? null : endereco.complemento.trim() || null,
          compradorBairro: ebook ? null : endereco.bairro.trim(),
          compradorCidade: ebook ? null : endereco.cidade.trim(),
          compradorUf: ebook ? null : endereco.uf.trim().toUpperCase(),
          quantidade,
          valorCentavos: precoUnitarioCentavos * quantidade,
          freteCentavos: aplicarFrete ? calcularFreteCentavos(quantidadePorAutor.get(vendedor.id) ?? quantidade) : null,
          freteServico: aplicarFrete ? "Correios — Registro Módico" : null,
          status: "Aguardando pagamento",
          grupoPedidoId,
        },
      ];
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Não foi possível montar o pedido." };
  }

  const freteTotalCentavos = rows.reduce((sum, r) => sum + (r.freteCentavos ?? 0), 0);
  const totalCentavos = rows.reduce((sum, r) => sum + r.valorCentavos, 0) + freteTotalCentavos;

  await prisma.order.createMany({ data: rows });

  const customerId = await criarOuBuscarCliente({
    nome: comprador.nome.trim(),
    cpf: comprador.cpf,
    email: comprador.email.trim(),
    telefone: comprador.telefone.trim(),
    cep: temFisico ? endereco.cep.trim() : "",
    numero: temFisico ? endereco.numero.trim() : "",
    complemento: temFisico ? endereco.complemento.trim() : "",
  });

  // Depois do pagamento a Asaas devolve o comprador para a página de agradecimento (é nela que a
  // conversão do Google Ads é registrada). Se a Asaas recusar o endereço de retorno, cria sem ele.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const dadosCobranca = {
    customerId: customerId ?? "",
    valueCentavos: totalCentavos,
    description: `Compra de livro(s) — Autores Independentes do Brasil (${rows.map((r) => r.livro).join(", ")})`.slice(0, 500),
    externalReference: grupoPedidoId,
  };
  let cobranca = customerId ? await criarCobranca({ ...dadosCobranca, successUrl: `${siteUrl}/pedido/obrigado?pedido=${grupoPedidoId}` }) : null;
  if (customerId && !cobranca) {
    console.error(`[checkout] Cobrança do pedido ${grupoPedidoId} falhou com o endereço de retorno; tentando sem ele.`);
    cobranca = await criarCobranca(dadosCobranca);
  }

  if (!cobranca) {
    // Rollback: sem cobrança real, não faz sentido manter o pedido registrado.
    await prisma.order.deleteMany({ where: { grupoPedidoId } });
    return { error: "Não foi possível iniciar o pagamento. Tente novamente em instantes." };
  }

  await prisma.order.updateMany({
    where: { grupoPedidoId },
    data: { asaasCustomerId: customerId, asaasPaymentId: cobranca.id },
  });

  revalidatePath("/painel");

  return { invoiceUrl: cobranca.invoiceUrl };
}

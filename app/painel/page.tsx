import type { Metadata } from "next";
import { requireAuthor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { garantirSlug } from "@/lib/autorSlug";
import { carregarDadosPrevia, urlPrevia } from "@/lib/previaAutor";
import PainelApp from "@/components/painel/PainelApp";
import type { DadosBienalPainel, DadosBienalNacionalPainel, DadosEditoraPainel } from "@/components/painel/types";
import { sincronizarAutoresDaEditora } from "@/lib/editoraAutores";
import { perfilHref } from "@/lib/slug";
import { PLANO_PREMIUM_PLUS, premiumPlusPodeEscolher } from "@/lib/contrato/config";
import { carregarOcupacao, horariosDasReservas } from "@/lib/contrato/agenda";
import { kitPorId } from "@/lib/kits";
import { temBienalNacional, limiteAutoresEditora, podeVenderLivros } from "@/lib/plans";
import { carregarOcupacaoNacional, reservasNacionalDoAutor } from "@/lib/bienalNacionalAgenda";
import { validadePlanoNacional } from "@/lib/bienalNacionalPlano";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Meu Painel" };

export default async function PainelPage({ searchParams }: { searchParams: Promise<{ mercadopago?: string; aba?: string }> }) {
  const authorSession = await requireAuthor();
  const { mercadopago, aba } = await searchParams;

  // Quem entra no painel já precisa ter o endereço amigável do perfil (aba "Divulgar meu perfil").
  await garantirSlug(authorSession.id);

  const [author, visualizacoesAgg, pedidosImpressao, kitsPendentes] = await Promise.all([
    prisma.author.findUniqueOrThrow({
      where: { id: authorSession.id },
      omit: { senhaHash: true },
      include: {
        books: { where: { OR: [{ ebookStatus: null }, { ebookStatus: { not: "retirado" } }] }, orderBy: { createdAt: "desc" } },
        eventos: { orderBy: { createdAt: "desc" } },
        fotos: { orderBy: { createdAt: "desc" } },
        portfolioEventos: { orderBy: { createdAt: "desc" } },
        orders: { orderBy: { createdAt: "desc" }, include: { book: { select: { capaUrl: true } } } },
        conversas: {
          orderBy: { createdAt: "desc" },
          include: { mensagens: { orderBy: { createdAt: "asc" } } },
        },
        avaliacoes: { orderBy: { createdAt: "desc" } },
        passkeys: { orderBy: { createdAt: "desc" }, omit: { publicKey: true } },
      },
    }),
    prisma.author.aggregate({ where: { status: "ativo" }, _max: { visualizacoes: true } }),
    prisma.pedidoImpressao.findMany({
      // O autor vê os pedidos pagos e os que aguardam pagamento (com o link para pagar); os cancelados por falta de pagamento somem.
      where: { authorId: authorSession.id, pagamentoStatus: { not: "cancelado" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, numero: true, titulo: true, tiragem: true, status: true, createdAt: true, pagamentoStatus: true, asaasInvoiceUrl: true },
    }),
    // Kits da Bienal comprados por este autor (logado na compra), já pagos e sem livro enviado para impressão.
    prisma.pedidoKit.findMany({
      where: { authorId: authorSession.id, status: "pago", impressao: null },
      orderBy: { createdAt: "desc" },
      select: { token: true, kit: true, numero: true },
    }),
  ]);

  const temSenha = authorSession.senhaHash != null;
  // Imagem que aparece quando o autor compartilha o link (mostrada na aba "Divulgar meu perfil").
  const dadosPrevia = author.slug ? await carregarDadosPrevia(author.slug) : null;
  const previaUrl = dadosPrevia ? urlPrevia(dadosPrevia) : null;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";

  // Agenda da Bienal Rio 2027: só o Premium+ tem essa aba.
  let bienal: DadosBienalPainel | null = null;
  if (author.plano === PLANO_PREMIUM_PLUS) {
    const [ocupacao, reserva] = await Promise.all([
      carregarOcupacao({ ignorarAutorId: author.id }),
      prisma.reservaBienalPremiumPlus.findUnique({ where: { authorId: author.id } }),
    ]);
    bienal = {
      ocupacao,
      reserva: reserva ? horariosDasReservas([{ tipo: "balcao", dia: reserva.dia, horaInicio: reserva.horaInicio }])[0] : null,
      podeEscolher: premiumPlusPodeEscolher(),
    };
  }

  // Premium Nacional: escolhe 1 bienal (4h) ou 2 bienais (2h em cada).
  let bienalNacional: DadosBienalNacionalPainel | null = null;
  if (temBienalNacional(author.plano)) {
    const [ocupacao, reservas] = await Promise.all([carregarOcupacaoNacional(author.id), reservasNacionalDoAutor(author.id)]);
    bienalNacional = { ocupacao, reservas, validoAte: validadePlanoNacional(author), plano: author.plano };
  }

  // Editora Parceira: lista os autores cadastrados por ela (e religa os perfis se o plano foi renovado).
  let editora: DadosEditoraPainel | null = null;
  const limiteAutores = limiteAutoresEditora(author.plano);
  if (limiteAutores > 0 && author.status === "ativo") {
    await sincronizarAutoresDaEditora(author.id, true);
    const autores = await prisma.author.findMany({
      where: { editoraId: author.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        slug: true,
        nome: true,
        bio: true,
        fotoUrl: true,
        fotos: { orderBy: { createdAt: "desc" }, select: { id: true, titulo: true, url: true } },
        eventos: { orderBy: { createdAt: "desc" }, select: { id: true, nome: true, diaInicio: true, mes: true, ano: true, local: true } },
        books: { orderBy: { createdAt: "desc" }, select: { id: true, titulo: true, genero: true, capaUrl: true, precoCentavos: true, estoque: true } },
      },
    });
    editora = {
      limiteAutores,
      vendeLivros: podeVenderLivros(author.plano),
      autores: autores.map((a) => ({ id: a.id, nome: a.nome, bio: a.bio ?? "", fotoUrl: a.fotoUrl, href: perfilHref(a), fotos: a.fotos, eventos: a.eventos, livros: a.books })),
    };
  }

  return (
    <PainelApp
      editora={editora}
      abaInicial={aba === "imprimir" ? "imprimir" : undefined}
      bienal={bienal}
      bienalNacional={bienalNacional}
      pedidosImpressao={pedidosImpressao.map((p) => ({
        id: p.id,
        numero: p.numero,
        titulo: p.titulo,
        tiragem: p.tiragem,
        status: p.status,
        aguardandoPagamento: p.pagamentoStatus === "aguardando",
        pagamentoUrl: p.pagamentoStatus === "aguardando" ? p.asaasInvoiceUrl : null,
        enviadoEm: p.createdAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
      }))}
      kitsPendentes={kitsPendentes.flatMap((k) => {
        const kit = kitPorId(k.kit);
        return kit ? [{ token: k.token, nome: kit.nome, numero: k.numero }] : [];
      })}
      author={author}
      temSenha={temSenha}
      mercadoPagoStatus={mercadopago}
      siteUrl={siteUrl}
      previaUrl={previaUrl}
      maxVisualizacoesGlobal={visualizacoesAgg._max.visualizacoes ?? 0}
    />
  );
}

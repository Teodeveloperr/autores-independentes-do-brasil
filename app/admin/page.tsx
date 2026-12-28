import type { Metadata } from "next";
import { getCurrentAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buscarSaldoAsaas } from "@/lib/asaas";
import { PAGAMENTOS_ESCONDIDOS } from "@/lib/impressao";
import AdminLoginGate from "@/components/admin/AdminLoginGate";
import AdminApp from "@/components/admin/AdminApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Administração" };

export default async function AdminPage() {
  const admin = await getCurrentAdmin();

  if (!admin) {
    return <AdminLoginGate />;
  }

  // Mesmo cálculo de data (string ISO em UTC) usado em app/api/track-visit/route.ts —
  // evita divergência de fuso horário entre quem grava e quem lê o contador.
  const hojeISO = new Date().toISOString().slice(0, 10);
  const inicioMesISO = `${hojeISO.slice(0, 7)}-01`;

  const [
    eventos,
    oportunidades,
    fotos,
    autores,
    artigos,
    talkShowVideos,
    avaliacoes,
    pedidos,
    pedidosReceita,
    assinaturaPagamentos,
    saldoAsaasCentavos,
    visitaHoje,
    visitasMesAgg,
    contratos,
    contratosSergipe,
    contratosPernambuco,
    contratosCeara,
    membrosEquipe,
    contratoConfig,
    premiumPlusBienal,
    acessosEbook,
    ebooks,
    pedidosImpressao,
    pedidosKit,
    inscricoesPremio,
    inscricoesPremioNacional,
    leadsEbook,
    convitesArtigo,
    avisosAdmin,
  ] = await Promise.all([
    prisma.collectiveEvent.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.opportunity.findMany({ orderBy: { prazoFinal: "asc" } }),
    prisma.collectiveGalleryPhoto.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.author.findMany({
      where: { status: { not: "encerrado" } },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { books: true } } },
    }),
    prisma.article.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.talkShowVideo.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.review.findMany({ orderBy: { createdAt: "desc" }, include: { author: { select: { nome: true } } } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, include: { author: { select: { nome: true } } } }),
    prisma.order.findMany({
      where: { status: { notIn: ["Aguardando pagamento", "Cancelado"] } },
      orderBy: { createdAt: "desc" },
      include: { author: { select: { plano: true } } },
    }),
    prisma.subscriptionPayment.findMany({ orderBy: { createdAt: "desc" }, include: { author: { select: { nome: true } } } }),
    buscarSaldoAsaas(),
    prisma.siteVisit.findUnique({ where: { data: new Date(hojeISO) } }),
    prisma.siteVisit.aggregate({ _sum: { contagem: true }, where: { data: { gte: new Date(inicioMesISO) } } }),
    // Sem o PDF e a assinatura (pesados e sensíveis): o PDF abre por uma rota própria só do admin.
    prisma.contratoBienal.findMany({
      orderBy: { createdAt: "desc" },
      omit: { pdf: true, assinaturaPng: true, codigoHash: true, assinaturaUserAgent: true },
      include: { reservas: true },
    }),
    prisma.contratoSergipe.findMany({
      orderBy: { createdAt: "desc" },
      omit: { pdf: true, assinaturaPng: true, codigoHash: true, assinaturaUserAgent: true },
      include: { reservas: true },
    }),
    prisma.contratoPernambuco.findMany({
      orderBy: { createdAt: "desc" },
      omit: { pdf: true, assinaturaPng: true, codigoHash: true, assinaturaUserAgent: true },
      include: { reservas: true },
    }),
    prisma.contratoCeara.findMany({
      orderBy: { createdAt: "desc" },
      omit: { pdf: true, assinaturaPng: true, codigoHash: true, assinaturaUserAgent: true },
      include: { reservas: true },
    }),
    prisma.membroEquipe.findMany({ orderBy: { createdAt: "asc" }, omit: { senhaHash: true } }),
    prisma.contratoConfig.findUnique({ where: { id: "unico" } }),
    prisma.author.findMany({
      where: { plano: "Autor Premium+", status: "ativo" }, // só o Premium+ antigo usa o horário único de balcão
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, email: true, reservaBienal: true },
    }),
    prisma.acessoEbook.findMany({
      orderBy: { concedidoEm: "desc" },
      include: {
        leitor: { select: { id: true, email: true, nome: true, ultimoAcessoEm: true, _count: { select: { sessoes: { where: { expiraEm: { gt: new Date() } } } } } } },
        book: { select: { titulo: true, author: { select: { nome: true } } } },
        order: { select: { id: true, status: true } },
      },
    }),
    prisma.book.findMany({
      where: { formato: "ebook" },
      orderBy: { createdAt: "desc" },
      select: { id: true, titulo: true, ebookStatus: true, ebookPaginas: true, ebookErro: true, ebookAtualizadoEm: true, author: { select: { nome: true } }, _count: { select: { acessosEbook: true } } },
    }),
    // Sem o hash do token nem os caminhos dos PDFs: os arquivos abrem por uma rota própria só do admin.
    // Só entram no painel os pedidos com pagamento confirmado (ou isentos: antigos e de kit). Os "aguardando" ficam escondidos.
    prisma.pedidoImpressao.findMany({
      where: { pagamentoStatus: { notIn: [...PAGAMENTOS_ESCONDIDOS] } },
      orderBy: { createdAt: "desc" },
      omit: { tokenHash: true, capaPath: true, mioloPath: true },
      include: { author: { select: { nome: true, email: true } }, pedidoKit: { select: { numero: true, kit: true } }, pagamentos: { orderBy: { createdAt: "asc" } } },
    }),
    // Sem CPF nem o código do link de agradecimento (o CPF fica na Asaas).
    prisma.pedidoKit.findMany({
      orderBy: { createdAt: "desc" },
      omit: { cpf: true, token: true, asaasCustomerId: true },
      include: { pagamentos: { orderBy: { createdAt: "asc" } }, impressao: { select: { numero: true, status: true } } },
    }),
    prisma.inscricaoPremio.findMany({ orderBy: { createdAt: "desc" }, omit: { pasta: true, token: true, nomesArquivos: true } }),
    prisma.inscricaoPremioNacional.findMany({ orderBy: { createdAt: "desc" }, omit: { pasta: true, token: true, aceites: true } }),
    prisma.leadEbook.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.conviteArtigo.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.avisoAdmin.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);

  return (
    <AdminApp
      eventos={eventos}
      oportunidades={oportunidades}
      fotos={fotos}
      autores={autores}
      artigos={artigos}
      talkShowVideos={talkShowVideos}
      avaliacoes={avaliacoes}
      pedidos={pedidos}
      pedidosReceita={pedidosReceita}
      assinaturaPagamentos={assinaturaPagamentos}
      saldoAsaasCentavos={saldoAsaasCentavos}
      contratos={contratos}
      contratosSergipe={contratosSergipe}
      contratosPernambuco={contratosPernambuco}
      contratosCeara={contratosCeara}
      membrosEquipe={membrosEquipe}
      assinaturaContratada={contratoConfig?.assinaturaContratadaPng ?? null}
      premiumPlusBienal={premiumPlusBienal}
      acessosEbook={acessosEbook}
      ebooks={ebooks}
      pedidosImpressao={pedidosImpressao}
      pedidosKit={pedidosKit}
      inscricoesPremio={inscricoesPremio}
      inscricoesPremioNacional={inscricoesPremioNacional}
      leadsEbook={leadsEbook}
      convitesArtigo={convitesArtigo}
      avisos={avisosAdmin}
      totpEnabled={admin.totpEnabled}
      premiumPlusPixKey={admin.premiumPlusPixKey}
      premiumPlusPixKeyType={admin.premiumPlusPixKeyType}
      visitasHoje={visitaHoje?.contagem ?? 0}
      visitasMes={visitasMesAgg._sum.contagem ?? 0}
    />
  );
}

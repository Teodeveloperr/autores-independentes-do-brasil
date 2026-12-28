import type { Metadata } from "next";
import { getCurrentAdmin, getCurrentMembroEquipe } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PAGAMENTOS_ESCONDIDOS } from "@/lib/impressao";
import EquipeLoginGate from "@/components/equipe/EquipeLoginGate";
import EquipeApp from "@/components/equipe/EquipeApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Área da Equipe", robots: { index: false, follow: false } };

export default async function EquipePage() {
  // O admin logado pode abrir esta tela só para ver o que a equipe vê (sem criar sessão de equipe).
  const [membro, admin] = await Promise.all([getCurrentMembroEquipe(), getCurrentAdmin()]);
  if (!membro && !admin) return <EquipeLoginGate />;

  // Só o que a equipe precisa: pedidos de impressão, sem o hash do token nem os caminhos dos PDFs (os arquivos abrem por
  // uma rota que confere a sessão). Nada de receita, contratos, pagamentos ou dados de outras áreas do admin.
  const pedidosImpressao = await prisma.pedidoImpressao.findMany({
    where: { pagamentoStatus: { notIn: [...PAGAMENTOS_ESCONDIDOS] } },
    orderBy: { createdAt: "desc" },
    omit: { tokenHash: true, capaPath: true, mioloPath: true },
    include: { author: { select: { nome: true, email: true } }, pedidoKit: { select: { numero: true, kit: true } }, pagamentos: { select: { id: true } } },
  });
  // A equipe não vê dinheiro: tira valores, pagamentos e repasses antes de mandar os dados ao navegador.
  const pedidosParaEquipe = pedidosImpressao.map((p) => ({ ...p, valorCentavos: null, valorLiquidoCentavos: null, repasseValorCentavos: null, repasseStatus: null, repasseErro: null, repasseAsaasTransferId: null, asaasInvoiceUrl: null, asaasPaymentId: null, asaasInstallmentId: null, token: null, pagamentos: [] }));

  return <EquipeApp nome={membro ? membro.nome : "Administrador"} visualizacaoAdmin={!membro} pedidosImpressao={pedidosParaEquipe} />;
}

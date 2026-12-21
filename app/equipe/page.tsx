import type { Metadata } from "next";
import { getCurrentMembroEquipe } from "@/lib/auth";
import { prisma } from "@/lib/db";
import EquipeLoginGate from "@/components/equipe/EquipeLoginGate";
import EquipeApp from "@/components/equipe/EquipeApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Área da Equipe", robots: { index: false, follow: false } };

export default async function EquipePage() {
  const membro = await getCurrentMembroEquipe();
  if (!membro) return <EquipeLoginGate />;

  // Só o que a equipe precisa: pedidos de impressão, sem o hash do token nem os caminhos dos PDFs (os arquivos abrem por
  // uma rota que confere a sessão). Nada de receita, contratos, pagamentos ou dados de outras áreas do admin.
  const pedidosImpressao = await prisma.pedidoImpressao.findMany({
    orderBy: { createdAt: "desc" },
    omit: { tokenHash: true, capaPath: true, mioloPath: true },
    include: { author: { select: { nome: true, email: true } }, pedidoKit: { select: { numero: true, kit: true } } },
  });

  return <EquipeApp nome={membro.nome} pedidosImpressao={pedidosImpressao} />;
}

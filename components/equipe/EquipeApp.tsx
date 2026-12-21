"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { equipeLogout } from "@/app/equipe/actions";
import { PedidosImpressao } from "@/components/admin/AdminImpressaoView";
import type { PedidoImpressaoAdminRow } from "@/components/admin/types";

export default function EquipeApp({ nome, visualizacaoAdmin = false, pedidosImpressao }: { nome: string; visualizacaoAdmin?: boolean; pedidosImpressao: PedidoImpressaoAdminRow[] }) {
  const router = useRouter();
  const [saindo, iniciar] = useTransition();

  function sair() {
    iniciar(async () => {
      await equipeLogout();
      router.refresh();
    });
  }

  return (
    <div style={{ minHeight: "100vh", background: "#F4F6FA" }}>
      <header style={{ background: "#002776", color: "white", padding: "14px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
        <div style={{ fontWeight: 700 }}>Área da Equipe</div>
        <div style={{ display: "flex", gap: "14px", alignItems: "center", fontSize: "13px" }}>
          <span>{nome}</span>
          {visualizacaoAdmin ? (
            <Link href="/admin" style={{ color: "white", border: "1px solid rgba(255,255,255,0.6)", padding: "6px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600 }}>
              ← Voltar ao admin
            </Link>
          ) : (
            <button type="button" onClick={sair} disabled={saindo} style={{ background: "transparent", color: "white", border: "1px solid rgba(255,255,255,0.6)", padding: "6px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600 }}>
              {saindo ? "Saindo..." : "Sair"}
            </button>
          )}
        </div>
      </header>
      {visualizacaoAdmin && (
        <div role="status" style={{ background: "#FFF6CC", color: "#5c4800", padding: "8px 24px", fontSize: "13px", textAlign: "center" }}>
          Visualização do administrador: é assim que a equipe enxerga esta área.
        </div>
      )}
      <main style={{ maxWidth: "1000px", margin: "0 auto", padding: "28px 20px" }}>
        <h1 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "6px" }}>Pedidos de impressão</h1>
        <p style={{ fontSize: "13px", color: "#666", marginBottom: "20px" }}>Consulta dos pedidos e download da capa e do miolo. A situação do pedido só é alterada pela administração.</p>
        <PedidosImpressao pedidos={pedidosImpressao} somenteLeitura />
      </main>
    </div>
  );
}

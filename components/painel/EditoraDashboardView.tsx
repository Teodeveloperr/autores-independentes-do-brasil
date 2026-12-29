"use client";

import type { AuthorWithRelations, DadosEditoraPainel, PainelView } from "./types";

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "20px" };
const botao: React.CSSProperties = { background: "#009B3A", color: "white", padding: "10px 20px", fontWeight: 700, borderRadius: "6px", fontSize: "13px", border: "none" };

/** Resumo da conta de uma editora: o que ela precisa ver ao entrar (autores, validade do plano, mensagens). */
export default function EditoraDashboardView({ author, editora, onNavigate }: { author: AuthorWithRelations; editora: DadosEditoraPainel | null; onNavigate: (view: PainelView) => void }) {
  const naoLidas = author.conversas.filter((c) => c.unread).length;
  const validade = author.planoParceladoAte ? new Date(author.planoParceladoAte).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${editora ? 3 : 2}, 1fr)`, gap: "20px" }}>
        {editora && (
          <div style={card}>
            <div style={{ fontSize: "13px", color: "#666" }}>Autores cadastrados</div>
            <div style={{ fontSize: "30px", fontWeight: 700, color: "#002776" }}>{editora.autores.length}/{editora.limiteAutores}</div>
          </div>
        )}
        <div style={card}>
          <div style={{ fontSize: "13px", color: "#666" }}>Plano {author.plano}</div>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "#002776", marginTop: "6px" }}>{validade ? `Válido até ${validade}` : "Ativo"}</div>
        </div>
        <div style={card}>
          <div style={{ fontSize: "13px", color: "#666" }}>Mensagens não lidas</div>
          <div style={{ fontSize: "30px", fontWeight: 700, color: "#002776" }}>{naoLidas}</div>
        </div>
      </div>
      {editora && (
      <div style={{ ...card, display: "flex", gap: "16px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 700, color: "#002776", marginBottom: "2px" }}>🏛️ Autores da editora</div>
          <div style={{ fontSize: "13px", color: "#666" }}>Cadastre os autores da editora e cuide da foto, da minibiografia, da galeria e da agenda de cada um.</div>
        </div>
        <button onClick={() => onNavigate("editora")} style={botao}>Gerenciar autores →</button>
      </div>
      )}
    </div>
  );
}

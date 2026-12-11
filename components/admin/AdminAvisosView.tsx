"use client";

import { useState, useTransition } from "react";
import { marcarAvisoLido, marcarTodosAvisosLidos } from "@/app/admin/actions";
import type { AvisoAdminRow } from "./types";

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "20px" };
const sp = { timeZone: "America/Sao_Paulo" } as const;

const ROTULO_TIPO: Record<string, { texto: string; cor: string; fundo: string }> = {
  "pagamento-sem-registro": { texto: "Pagamento sem registro", cor: "#C0392B", fundo: "#FDECEA" },
  "cadastro-nao-concluido": { texto: "Cadastro não concluído", cor: "#B26A00", fundo: "#FFF4E0" },
  "conta-excluida": { texto: "Conta excluída", cor: "#555", fundo: "#EEE" },
};

function dataHora(d: Date): string {
  return new Date(d).toLocaleString("pt-BR", { ...sp, dateStyle: "short", timeStyle: "short" });
}

// Avisos que o site gera para a equipe (lib/avisosAdmin.ts): pagamentos que não acharam conta, cadastros que
// não viraram conta e contas que a própria autora excluiu. Os dois primeiros também chegam por e-mail.
export default function AdminAvisosView({ avisos }: { avisos: AvisoAdminRow[] }) {
  const [filtro, setFiltro] = useState<"nao-lidos" | "todos">("nao-lidos");
  const [lidos, setLidos] = useState<Set<string>>(new Set());
  const [pendente, iniciar] = useTransition();

  const estaLido = (a: AvisoAdminRow) => !!a.lidoEm || lidos.has(a.id);
  const naoLidos = avisos.filter((a) => !estaLido(a)).length;
  const lista = avisos.filter((a) => filtro === "todos" || !estaLido(a));

  function marcar(id: string) {
    setLidos((s) => new Set(s).add(id));
    iniciar(async () => {
      await marcarAvisoLido(id);
    });
  }
  function marcarTodos() {
    setLidos(new Set(avisos.map((a) => a.id)));
    iniciar(async () => {
      await marcarTodosAvisosLidos();
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, color: "#002776" }}>🔔 Avisos</h1>
          <p style={{ fontSize: "13px", color: "#666", marginTop: "4px" }}>
            {naoLidos === 0 ? "Nenhum aviso novo." : `${naoLidos} ${naoLidos === 1 ? "aviso novo" : "avisos novos"}.`} Aqui aparecem pagamentos que não acharam conta, cadastros que não viraram conta e contas que a autora excluiu.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value as "nao-lidos" | "todos")} style={{ padding: "8px 12px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }}>
            <option value="nao-lidos">Só não lidos</option>
            <option value="todos">Todos</option>
          </select>
          <button type="button" disabled={naoLidos === 0 || pendente} onClick={marcarTodos} style={{ padding: "8px 14px", border: "1px solid #002776", color: "#002776", background: "white", borderRadius: "6px", fontSize: "13px", fontWeight: 600, opacity: naoLidos === 0 ? 0.5 : 1 }}>
            Marcar todos como lidos
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {lista.map((a) => {
          const tipo = ROTULO_TIPO[a.tipo] ?? { texto: a.tipo, cor: "#555", fundo: "#EEE" };
          const lido = estaLido(a);
          return (
            <div key={a.id} style={{ ...card, borderLeft: `4px solid ${lido ? "#DDD" : tipo.cor}`, opacity: lido ? 0.75 : 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
                <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ background: tipo.fundo, color: tipo.cor, fontSize: "11px", fontWeight: 700, padding: "2px 10px", borderRadius: "10px" }}>{tipo.texto}</span>
                  <span style={{ fontSize: "12px", color: "#666" }}>{dataHora(a.createdAt)}</span>
                </div>
                {!lido && (
                  <button type="button" onClick={() => marcar(a.id)} style={{ fontSize: "12px", color: "#002776", background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}>
                    Marcar como lido
                  </button>
                )}
              </div>
              <div style={{ fontWeight: 700, color: "#262626", marginTop: "8px" }}>{a.titulo}</div>
              <p style={{ fontSize: "13px", color: "#444", marginTop: "6px", whiteSpace: "pre-wrap" }}>{a.detalhe}</p>
            </div>
          );
        })}
        {lista.length === 0 && <div style={{ ...card, textAlign: "center", color: "#666" }}>{filtro === "nao-lidos" ? "Nada novo por aqui." : "Nenhum aviso registrado ainda."}</div>}
      </div>
    </div>
  );
}

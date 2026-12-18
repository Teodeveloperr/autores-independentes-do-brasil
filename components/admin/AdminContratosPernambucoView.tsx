"use client";

import { useMemo, useState } from "react";
import { baixarCsv, reais } from "@/lib/csv";
import { brl } from "@/lib/format";
import { DIAS_BIENAL, PACOTES, PACOTES_CONTRATO, formatarNumeroContrato, rotuloHorario, type PacoteContrato } from "@/lib/contratoPernambuco/config";
import { rotuloFormaPagamento } from "@/lib/contratoPernambuco/formas";
import type { ContratoPernambucoAdminRow } from "./types";

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "22px" };
const titulo: React.CSSProperties = { fontWeight: 700, color: "#002776", marginBottom: "12px" };
const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.04em", color: "#666", borderBottom: "1px solid #E0E0E0", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "8px 10px", fontSize: "13px", borderBottom: "1px solid #F0F0F0", verticalAlign: "top" };
const campo: React.CSSProperties = { padding: "8px 10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" };

const ROTULO_STATUS: Record<string, { texto: string; fundo: string; cor: string }> = {
  assinado: { texto: "Aguardando pagamento", fundo: "#FFF6CC", cor: "#6b5400" },
  pago: { texto: "Pago", fundo: "#E3F4EA", cor: "#0a6130" },
  rascunho: { texto: "Não assinado", fundo: "#ECECF1", cor: "#3b4254" },
};

function dataHora(d: Date | null): string {
  return d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "";
}

function numeroDe(c: ContratoPernambucoAdminRow): string {
  return c.numero ? formatarNumeroContrato(c.numero) : "";
}

/** Agenda do contrato: o bloco do lançamento ou os dias de presença escolhidos (vazio no Premium). */
function horarioDe(c: ContratoPernambucoAdminRow): string {
  return [...c.reservas]
    .sort((a, b) => a.dia.getTime() - b.dia.getTime() || a.horaInicio - b.horaInicio)
    .map((r) => rotuloHorario({ dia: r.dia.toISOString().slice(0, 10), horaInicio: r.horaInicio }, c.pacote as PacoteContrato))
    .join("; ");
}

export default function AdminContratosPernambucoView({ contratos }: { contratos: ContratoPernambucoAdminRow[] }) {
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("todos");

  // Rascunhos (quem ainda não assinou) não são contratos de verdade: ficam fora da lista e dos totais.
  const assinados = useMemo(() => contratos.filter((c) => c.status !== "rascunho"), [contratos]);
  const rascunhosAbertos = contratos.length - assinados.length;

  const resumo = useMemo(() => {
    const pagos = assinados.filter((c) => c.status === "pago");
    const aguardando = assinados.filter((c) => c.status === "assinado");
    return {
      quantidadePagos: pagos.length,
      totalPago: pagos.reduce((s, c) => s + c.valorCentavos, 0),
      quantidadeAguardando: aguardando.length,
      totalAguardando: aguardando.reduce((s, c) => s + c.valorCentavos, 0),
      porPacote: PACOTES_CONTRATO.map((p) => {
        const lista = pagos.filter((c) => c.pacote === p);
        return { pacote: p, quantidade: lista.length, total: lista.reduce((s, c) => s + c.valorCentavos, 0) };
      }),
    };
  }, [assinados]);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return assinados
      .filter((c) => statusFiltro === "todos" || c.status === statusFiltro)
      .filter((c) => !termo || [c.nome, c.email, c.cpfCnpj, numeroDe(c)].some((v) => v.toLowerCase().includes(termo)))
      .sort((a, b) => (b.assinadoEm?.getTime() ?? 0) - (a.assinadoEm?.getTime() ?? 0));
  }, [assinados, busca, statusFiltro]);

  // Agenda: só contratos assinados contam. Cada reserva (bloco de lançamento ou dia de presença) aparece no seu dia.
  const agendaPorDia = useMemo(() => {
    const mapa = new Map<string, { hora: number; texto: string; nome: string; numero: string; confirmado: boolean }[]>();
    for (const c of assinados) {
      for (const r of c.reservas) {
        const dia = r.dia.toISOString().slice(0, 10);
        const itens = mapa.get(dia) ?? [];
        itens.push({ hora: r.horaInicio, texto: rotuloHorario({ dia, horaInicio: r.horaInicio }, c.pacote as PacoteContrato), nome: c.nome, numero: numeroDe(c), confirmado: r.status === "confirmado" });
        mapa.set(dia, itens);
      }
    }
    return mapa;
  }, [assinados]);

  function exportarContratos() {
    baixarCsv(
      "contratos-bienal-pernambuco.csv",
      ["Contrato", "Status", "Assinado em", "Pago em", "Nome", "CPF/CNPJ", "E-mail", "Telefone", "Pacote", "Forma de pagamento", "Agenda (lançamento ou dias de presença)", "Valor", "Valor líquido"],
      lista.map((c) => [
        numeroDe(c),
        ROTULO_STATUS[c.status]?.texto ?? c.status,
        dataHora(c.assinadoEm),
        dataHora(c.pagoEm),
        c.nome,
        c.cpfCnpj,
        c.email,
        c.telefone,
        PACOTES[c.pacote as PacoteContrato]?.nome ?? c.pacote,
        rotuloFormaPagamento(c.formaPagamento, c.parcelas),
        horarioDe(c),
        reais(c.valorCentavos),
        c.valorLiquidoCentavos !== null ? reais(c.valorLiquidoCentavos) : "",
      ])
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "4px" }}>Contratos da Bienal de Pernambuco</h2>
        <p style={{ fontSize: "13px", color: "#666" }}>
          Contratos feitos pelo site para a XVI Bienal Internacional do Livro de Pernambuco (1 a 10 de outubro de 2027). A assinatura da contratada é a mesma da aba Contratos.
        </p>
      </div>

      <div style={card}>
        <div style={titulo}>Resumo</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px", fontSize: "13px", lineHeight: 1.7 }}>
          <div><strong>{resumo.quantidadePagos}</strong> pagos<br />{brl(resumo.totalPago)}</div>
          <div><strong>{resumo.quantidadeAguardando}</strong> aguardando pagamento<br />{brl(resumo.totalAguardando)}</div>
          {resumo.porPacote.map((p) => (
            <div key={p.pacote}>
              <strong>{PACOTES[p.pacote].nome}</strong>: {p.quantidade} pagos<br />{brl(p.total)}
            </div>
          ))}
        </div>
      </div>

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "12px" }}>
          <div style={{ ...titulo, marginBottom: 0 }}>Contratos ({lista.length})</div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, e-mail, CPF ou nº" aria-label="Buscar contrato" style={{ ...campo, minWidth: "220px" }} />
            <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value)} aria-label="Filtrar por situação" style={campo}>
              <option value="todos">Todas as situações</option>
              <option value="assinado">Aguardando pagamento</option>
              <option value="pago">Pagos</option>
            </select>
            <button type="button" onClick={exportarContratos} style={{ ...campo, background: "white", fontWeight: 600, color: "#002776" }}>
              Exportar CSV
            </button>
          </div>
        </div>
        {rascunhosAbertos > 0 && (
          <p style={{ fontSize: "12px", color: "#666", marginBottom: "10px" }}>
            {rascunhosAbertos} {rascunhosAbertos === 1 ? "pessoa começou" : "pessoas começaram"} o contrato e ainda não assinaram. Esses rascunhos não aparecem na lista.
          </p>
        )}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "760px" }}>
            <thead>
              <tr>
                <th style={th}>Contrato</th><th style={th}>Assinado</th><th style={th}>Contratante</th><th style={th}>Pacote</th><th style={th}>Pagamento</th><th style={th}>Valor</th><th style={th}>Situação</th><th style={th}>PDF</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => {
                const status = ROTULO_STATUS[c.status] ?? ROTULO_STATUS.rascunho;
                const horario = horarioDe(c);
                return (
                  <tr key={c.id}>
                    <td style={{ ...td, whiteSpace: "nowrap", fontWeight: 600 }}>{numeroDe(c)}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{dataHora(c.assinadoEm)}</td>
                    <td style={td}>
                      <div style={{ fontWeight: 600 }}>{c.nome}</div>
                      <div style={{ fontSize: "12px", color: "#666" }}>{c.email} · {c.telefone}</div>
                    </td>
                    <td style={td}>
                      {PACOTES[c.pacote as PacoteContrato]?.nome ?? c.pacote}
                      {horario && <div style={{ fontSize: "11px", color: "#666" }}>{horario}</div>}
                    </td>
                    <td style={td}>{rotuloFormaPagamento(c.formaPagamento, c.parcelas)}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{brl(c.valorCentavos)}</td>
                    <td style={td}>
                      <span style={{ background: status.fundo, color: status.cor, padding: "2px 10px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, whiteSpace: "nowrap" }}>{status.texto}</span>
                      {c.agendaConflito && <div style={{ fontSize: "11px", color: "#C0392B", fontWeight: 600, marginTop: "4px" }}>Conflito de horário: confira a agenda</div>}
                    </td>
                    <td style={td}><a href={`/api/admin/contratos-pernambuco/${c.id}/pdf`} target="_blank" rel="noopener noreferrer" style={{ color: "#002776", fontWeight: 600 }}>Abrir</a></td>
                  </tr>
                );
              })}
              {lista.length === 0 && <tr><td colSpan={8} style={{ ...td, textAlign: "center", color: "#666", padding: "24px" }}>Nenhum contrato encontrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div style={card}>
        <div style={titulo}>Agenda do evento</div>
        <p style={{ fontSize: "12px", color: "#666", marginBottom: "12px" }}>Lançamentos: até 4 por bloco de 2h. Dias de presença (Standard e Single): até 4 por dia. Itens em itálico ainda aguardam o pagamento. O Premium não ocupa agenda.</p>
        {agendaPorDia.size === 0 ? (
          <p style={{ fontSize: "13px", color: "#666" }}>Nenhum horário reservado ainda.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {DIAS_BIENAL.filter((d) => agendaPorDia.has(d)).map((dia) => {
              const itens = (agendaPorDia.get(dia) ?? []).sort((a, b) => a.hora - b.hora);
              return (
                <details key={dia} open style={{ border: "1px solid #E0E0E0", borderRadius: "8px", padding: "10px 14px" }}>
                  <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "13px" }}>
                    {dia.split("-").reverse().join("/")} ({itens.length} {itens.length === 1 ? "item" : "itens"})
                  </summary>
                  <ul style={{ margin: "10px 0 0", paddingLeft: "18px", fontSize: "13px", lineHeight: 1.8 }}>
                    {itens.map((i, idx) => (
                      <li key={idx} style={{ fontStyle: i.confirmado ? "normal" : "italic" }}>
                        {i.texto.replace(/^[^:]*: /, "")} ({i.texto.startsWith("Presença") ? "presença" : "lançamento"}): {i.nome} ({i.numero})
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

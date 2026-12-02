"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { marcarPedidoEnviado, setOrderStatus } from "@/app/painel/actions";
import { ehCodigoCorreios, normalizarCodigoRastreio, validarCodigoRastreio } from "@/lib/rastreio";
import { brl } from "@/lib/format";
import type { AuthorWithRelations } from "./types";

const FILTERS = ["Todos", "Aguardando pagamento", "Pago", "Aguardando envio", "Enviado", "Entregue", "Cancelado"];
const STATUS_COLOR: Record<string, string> = {
  "Aguardando pagamento": "#C0392B",
  Pago: "#009B3A",
  "Aguardando envio": "#A87900",
  Enviado: "#002776",
  Entregue: "#6B4EAF",
  Cancelado: "#999999",
};

export default function PedidosView({ author }: { author: AuthorWithRelations }) {
  const [filter, setFilter] = useState("Todos");
  const [, startTransition] = useTransition();
  const [erro, setErro] = useState<{ id: string; mensagem: string } | null>(null);
  // Janela que pede o código de rastreio ao marcar um pedido como "Enviado".
  const [envio, setEnvio] = useState<{ id: string; livro: string; comprador: string; email: string | null } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erroEnvio, setErroEnvio] = useState("");
  const [enviandoCodigo, setEnviandoCodigo] = useState(false);
  const router = useRouter();

  const pedidos = author.orders.filter((p) => filter === "Todos" || p.status === filter);

  function abrirEnvio(p: { id: string; livro: string; comprador: string; compradorEmail: string | null }) {
    setCodigo("");
    setErroEnvio("");
    setEnvio({ id: p.id, livro: p.livro, comprador: p.comprador, email: p.compradorEmail });
  }

  async function confirmarEnvio() {
    if (!envio || enviandoCodigo) return;
    const normalizado = normalizarCodigoRastreio(codigo);
    const problema = validarCodigoRastreio(normalizado);
    if (problema) return setErroEnvio(problema);
    setErroEnvio("");
    setEnviandoCodigo(true);
    try {
      const resultado = await marcarPedidoEnviado(envio.id, normalizado);
      if (resultado?.error) return setErroEnvio(resultado.error);
      setEnvio(null);
      router.refresh();
    } catch {
      setErroEnvio("Não foi possível marcar como enviado agora. Tente de novo.");
    } finally {
      setEnviandoCodigo(false);
    }
  }

  function onStatusChange(id: string, status: string) {
    setErro(null);
    // "Enviado" pede o código de rastreio antes de mudar (a lista só muda depois da confirmação).
    if (status === "Enviado") {
      const pedido = author.orders.find((o) => o.id === id);
      if (pedido && pedido.status !== "Enviado") return abrirEnvio(pedido);
    }
    startTransition(async () => {
      const resultado = await setOrderStatus(id, status);
      if (resultado?.error) {
        setErro({ id, mensagem: resultado.error });
      }
      router.refresh();
    });
  }

  return (
    <div>
      <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "20px" }}>Pedidos</h2>
      <div style={{ display: "flex", gap: "10px", marginBottom: "20px", flexWrap: "wrap" }}>
        {FILTERS.map((label) => (
          <button
            key={label}
            onClick={() => setFilter(label)}
            style={{
              background: filter === label ? "#002776" : "white",
              color: filter === label ? "white" : "#262626",
              border: filter === label ? "none" : "1px solid #DDD",
              padding: "8px 16px",
              borderRadius: "20px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div style={{ background: "white", borderRadius: "10px", overflow: "hidden" }}>
        {pedidos.map((p) => (
          <div key={p.id} style={{ display: "flex", gap: "16px", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid #F0F0F0", flexWrap: "wrap" }}>
            <div
              style={{
                width: "48px",
                height: "64px",
                borderRadius: "4px",
                flexShrink: 0,
                backgroundColor: p.book?.capaUrl ? "#F6F6F6" : "#E0E0E0",
                backgroundImage: p.book?.capaUrl ? `url(${p.book.capaUrl})` : undefined,
                backgroundSize: "contain",
                backgroundPosition: "center",
                backgroundRepeat: "no-repeat",
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "14px" }}>
                {p.livro} {p.formato === "ebook" ? "(e-book)" : p.quantidade > 1 ? `(x${p.quantidade})` : ""}
              </div>
              <div style={{ fontSize: "12px", color: "#666" }}>
                Pedido #{p.id.slice(-6)} • {p.createdAt.toLocaleDateString("pt-BR")} • Comprador: {p.comprador}
                {p.compradorEmail ? ` (${p.compradorEmail})` : ""}
                {p.compradorTelefone ? ` • ${p.compradorTelefone}` : ""}
              </div>
              {p.compradorRua && (
                <div style={{ fontSize: "12px", color: "#666" }}>
                  📦 {p.compradorRua}, {p.compradorNumero}
                  {p.compradorComplemento ? ` - ${p.compradorComplemento}` : ""} - {p.compradorBairro}, {p.compradorCidade}/{p.compradorUf} - CEP {p.compradorCep}
                </div>
              )}
              {p.freteCentavos != null && (
                <div style={{ fontSize: "12px", color: "#666" }}>
                  🚚 Frete: {brl(p.freteCentavos)}{p.freteServico ? ` (${p.freteServico})` : ""}
                </div>
              )}
              {p.codigoRastreio && (
                <div style={{ fontSize: "12px", color: "#262626" }}>
                  🔎 Rastreio: <b style={{ letterSpacing: "0.5px" }}>{p.codigoRastreio}</b>
                  {ehCodigoCorreios(p.codigoRastreio) ? " (Correios)" : ""}
                </div>
              )}
              {erro?.id === p.id && (
                <div style={{ fontSize: "12px", color: "#C0392B", marginTop: "4px" }}>⚠️ {erro.mensagem}</div>
              )}
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontWeight: 700, color: "#002776", fontSize: "14px" }}>{brl(p.valorCentavos + (p.freteCentavos ?? 0))}</div>
              {p.freteCentavos != null && <div style={{ fontSize: "11px", color: "#999" }}>+ {brl(p.freteCentavos)} frete</div>}
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <select
                value={p.status}
                onChange={(e) => onStatusChange(p.id, e.target.value)}
                disabled={p.status === "Entregue" || p.status === "Cancelado"}
                style={{ padding: "6px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: 700, border: "1px solid #DDD", color: STATUS_COLOR[p.status] ?? "#666" }}
              >
                <option>Aguardando pagamento</option>
                <option>Pago</option>
                <option>Aguardando envio</option>
                <option>Enviado</option>
                {p.status === "Entregue" && <option>Entregue</option>}
                {p.status === "Cancelado" && <option>Cancelado</option>}
              </select>
              {p.status === "Cancelado" && (
                <div style={{ fontSize: "11px", color: "#999", marginTop: "4px", maxWidth: "180px" }}>
                  Pedido cancelado — o pagamento não foi concluído a tempo ou foi estornado.
                </div>
              )}
              {p.formato === "ebook" && p.status === "Entregue" && p.repasseStatus !== "transferido" && p.repasseStatus !== "erro" && (
                <div style={{ fontSize: "11px", color: "#A87900", marginTop: "4px", maxWidth: "180px" }}>
                  📖 E-book liberado ao leitor. {p.disponivelEm ? "Repasse em processamento." : "O repasse sai quando o valor ficar disponível (Pix: na hora; cartão: cerca de 32 dias)."}
                </div>
              )}
              {p.confirmacaoEnviadaEm && p.repasseStatus !== "transferido" && p.repasseStatus !== "erro" && (
                <div style={{ fontSize: "11px", color: "#A87900", marginTop: "4px", maxWidth: "180px" }}>
                  ⏳ Aguardando confirmação do comprador (ou liberação em até 7 dias)
                </div>
              )}
              {!p.confirmacaoEnviadaEm && p.status !== "Aguardando pagamento" && p.status !== "Entregue" && p.status !== "Cancelado" && (
                <div style={{ fontSize: "11px", color: "#999", marginTop: "4px", maxWidth: "180px" }}>
                  Se não marcar como enviado, o comprador recebe um lembrete automático em até 3 dias após a compra.
                </div>
              )}
              {p.repasseStatus === "transferido" && (
                <div style={{ fontSize: "11px", color: "#009B3A", marginTop: "4px", maxWidth: "180px" }}>
                  ✅ Repasse enviado — {p.formato === "ebook" ? "e-book, sem espera de entrega" : p.confirmadoEm ? "confirmado pelo comprador" : "liberado automaticamente"}
                </div>
              )}
              {p.repasseStatus === "erro" && (
                <div style={{ fontSize: "11px", color: "#C0392B", marginTop: "4px", maxWidth: "180px" }}>
                  ⚠️ Erro no repasse: {p.repasseErro}
                </div>
              )}
            </div>
          </div>
        ))}
        {pedidos.length === 0 && (
          <div style={{ padding: "32px", textAlign: "center", color: "#666", fontSize: "14px" }}>Nenhum pedido nesta categoria.</div>
        )}
      </div>

      {envio && (
        <div
          onClick={(ev) => ev.target === ev.currentTarget && !enviandoCodigo && setEnvio(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,20,60,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", overflowY: "auto" }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="envio-titulo"
            onSubmit={(ev) => { ev.preventDefault(); confirmarEnvio(); }}
            style={{ background: "white", borderRadius: "10px", width: "100%", maxWidth: "460px", padding: "26px", boxShadow: "0 20px 60px rgba(0,0,0,0.35)", margin: "auto" }}
          >
            <h3 id="envio-titulo" style={{ fontSize: "20px", fontWeight: 700, color: "#002776", margin: "0 0 6px" }}>Marcar como enviado</h3>
            <p style={{ fontSize: "13px", color: "#555", lineHeight: 1.55, margin: "0 0 16px" }}>
              <b>{envio.livro}</b>, para {envio.comprador}. Informe o código de rastreio do envio: o comprador receberá por e-mail o aviso de que o pedido foi enviado, com este código.
            </p>
            <label htmlFor="envio-codigo" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Código de rastreio *</label>
            <input
              id="envio-codigo"
              type="text"
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              value={codigo}
              onChange={(ev) => { setCodigo(ev.target.value); setErroEnvio(""); }}
              placeholder="AA123456789BR"
              style={{ width: "100%", boxSizing: "border-box", padding: "12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "16px", letterSpacing: "1px", textTransform: "uppercase" }}
            />
            <p style={{ fontSize: "12px", color: "#777", margin: "6px 0 0" }}>Nos Correios o código tem 13 caracteres (2 letras, 9 números e 2 letras).</p>
            {!envio.email && (
              <p style={{ fontSize: "12px", color: "#A87900", margin: "10px 0 0" }}>⚠️ Este pedido não tem e-mail do comprador, então o aviso não será enviado. Passe o código a ele por outro canal.</p>
            )}
            {erroEnvio && <div role="alert" style={{ background: "#FDECEA", color: "#B71C1C", padding: "10px 12px", borderRadius: "6px", fontSize: "13px", marginTop: "12px" }}>{erroEnvio}</div>}
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "20px" }}>
              <button type="button" onClick={() => setEnvio(null)} disabled={enviandoCodigo} style={{ background: "white", border: "1px solid #CFCFCF", borderRadius: "6px", padding: "10px 18px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}>
                Cancelar
              </button>
              <button type="submit" disabled={enviandoCodigo} style={{ background: enviandoCodigo ? "#8a98b8" : "#009B3A", color: "white", border: "none", borderRadius: "6px", padding: "10px 18px", fontSize: "14px", fontWeight: 700, cursor: enviandoCodigo ? "wait" : "pointer" }}>
                {enviandoCodigo ? "Enviando..." : "Confirmar envio"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

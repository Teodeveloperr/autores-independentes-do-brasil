"use client";

import { useState, useSyncExternalStore } from "react";
import { copiarTexto } from "@/lib/copiarTexto";

// Link público de um evento (/evento/<id>) com os atalhos para compartilhar: copiar, WhatsApp e, no celular,
// o menu de compartilhar do aparelho (Instagram, Telegram, e-mail...). Usado na agenda do autor (painel) e na própria
// página pública do evento.

// Mesmo endereço no servidor e no navegador (vem de uma variável do build), para o link não mudar na hidratação.
const ENDERECO_DO_SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br").replace(/\/+$/, "");

const semAssinatura = () => () => {};

export default function CompartilharEvento({
  id,
  nome,
  quando,
  local,
  titulo = "Link para compartilhar este evento",
  onFechar,
}: {
  id: string;
  nome: string;
  /** Data por extenso, já formatada (ex.: "10 a 15 de janeiro de 2027"). */
  quando: string;
  local: string;
  titulo?: string;
  onFechar?: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const link = `${ENDERECO_DO_SITE}/evento/${id}`;
  // O menu de compartilhar do aparelho só existe em alguns navegadores (celulares): detectado só no navegador.
  const temMenuDoAparelho = useSyncExternalStore(semAssinatura, () => typeof navigator.share === "function", () => false);
  const texto = `Vou participar de ${nome}, ${quando}, em ${local}! Veja os detalhes:`;

  async function copiar() {
    if (await copiarTexto(link)) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    }
  }

  async function compartilharNoAparelho() {
    try {
      await navigator.share({ title: nome, text: texto, url: link });
    } catch {
      /* a pessoa cancelou o compartilhamento */
    }
  }

  const botao: React.CSSProperties = { border: "1px solid #CFCFCF", background: "white", color: "#262626", padding: "9px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" };

  return (
    <div style={{ background: "#F2F7F3", border: "1px solid #CFE5D6", borderRadius: "8px", padding: "14px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
        <div style={{ fontSize: "13px", fontWeight: 700, color: "#007A2E" }}>🔗 {titulo}</div>
        {onFechar && (
          <button type="button" onClick={onFechar} aria-label="Fechar" style={{ background: "none", border: "none", fontSize: "16px", color: "#666", cursor: "pointer", padding: "0 4px" }}>
            ✕
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <input
          readOnly
          value={link}
          onFocus={(ev) => ev.currentTarget.select()}
          aria-label="Link do evento"
          style={{ flex: "1 1 220px", minWidth: 0, padding: "9px 10px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "13px", background: "white", color: "#333" }}
        />
        <button type="button" onClick={copiar} style={{ ...botao, background: copiado ? "#009B3A" : "#002776", color: "white", border: "none" }}>
          {copiado ? "✓ Link copiado!" : "Copiar link"}
        </button>
      </div>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "10px" }}>
        <a href={`https://wa.me/?text=${encodeURIComponent(`${texto} ${link}`)}`} target="_blank" rel="noopener noreferrer" style={botao}>
          💬 Enviar no WhatsApp
        </a>
        {temMenuDoAparelho && (
          <button type="button" onClick={compartilharNoAparelho} style={botao}>
            📤 Outros aplicativos
          </button>
        )}
      </div>
    </div>
  );
}

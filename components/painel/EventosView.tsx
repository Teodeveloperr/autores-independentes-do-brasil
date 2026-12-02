"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addEvent, updateEvent, removeEvent } from "@/app/painel/actions";
import { descreverDataEvento, formatEventoDia } from "@/lib/format";
import CompartilharEvento from "@/components/CompartilharEvento";
import { podeUsarRecursosExtras } from "@/lib/plans";
import { MESES_EVENTO as MESES, STATUS_EVENTO } from "@/lib/painelOptions";
import type { AuthorWithRelations } from "./types";

const chipStyle = (status: string): React.CSSProperties => ({
  fontSize: "11px",
  fontWeight: 700,
  padding: "4px 10px",
  borderRadius: "12px",
  background: status === "Confirmado" ? "#E3F4E9" : "#FDF3D7",
  color: status === "Confirmado" ? "#009B3A" : "#A87900",
  whiteSpace: "nowrap",
  flexShrink: 0,
});

export default function EventosView({ author }: { author: AuthorWithRelations }) {
  const [pending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  // Evento cujo link de compartilhamento está aberto (e se acabou de ser criado, para mostrar a mensagem de "adicionado").
  const [compartilhando, setCompartilhando] = useState<{ id: string; novo: boolean } | null>(null);
  const router = useRouter();

  const editing = author.eventos.find((ev) => ev.id === editingId) ?? null;
  const anoAtual = new Date().getFullYear();
  const podeUsar = podeUsarRecursosExtras(author.plano);

  function onSubmit(formData: FormData) {
    setErro("");
    startTransition(async () => {
      const resultado: { error?: string; id?: string } = editingId ? await updateEvent(editingId, formData) : await addEvent(formData);
      if (resultado?.error) {
        setErro(resultado.error);
        return;
      }
      if (editingId) setEditingId(null);
      // Evento novo: já abre o link para o autor compartilhar.
      else if (resultado.id) setCompartilhando({ id: resultado.id, novo: true });
      router.refresh();
    });
  }

  function onRemove(id: string) {
    if (editingId === id) setEditingId(null);
    if (compartilhando?.id === id) setCompartilhando(null);
    startTransition(async () => {
      await removeEvent(id);
      router.refresh();
    });
  }

  if (!podeUsar) {
    return (
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "20px" }}>Minha Agenda de Eventos</h2>
        <div style={{ textAlign: "center", background: "white", borderRadius: "10px", padding: "40px 24px" }}>
          <div style={{ fontSize: "28px", marginBottom: "12px" }}>✨</div>
          <p style={{ fontSize: "14px", color: "#444", lineHeight: 1.6, maxWidth: "380px", margin: "0 auto 20px" }}>
            A agenda de eventos é um recurso do plano Essencial em diante. Faça upgrade pra divulgar suas participações em bienais, lançamentos e feiras.
          </p>
          <a
            href="/assinatura"
            style={{ display: "inline-block", background: "#009B3A", color: "white", padding: "10px 24px", borderRadius: "6px", fontWeight: 600, fontSize: "13px", textDecoration: "none" }}
          >
            Fazer upgrade do plano
          </a>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "20px" }}>Minha Agenda de Eventos</h2>
      <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "20px", alignItems: "start" }}>
        <form key={editingId ?? "new"} action={onSubmit} style={{ background: "white", borderRadius: "10px", padding: "24px", display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ fontWeight: 700, color: "#002776", marginBottom: "4px" }}>
            {editing ? "✏️ Editar evento" : "📅 Adicionar evento à agenda"}
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Nome do evento</label>
            <input name="nome" type="text" required defaultValue={editing?.nome} placeholder="Ex: Bienal do Livro – SP" style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Dia (início)</label>
              <input name="diaInicio" type="number" required min={1} max={31} defaultValue={editing?.diaInicio} placeholder="10" style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Dia (fim, opcional)</label>
              <input name="diaFim" type="number" min={1} max={31} defaultValue={editing?.diaFim ?? undefined} placeholder="15" style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Mês</label>
              <select name="mes" defaultValue={editing?.mes ?? "JAN"} style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }}>
                {MESES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Ano</label>
              <input name="ano" type="number" required min={anoAtual} max={anoAtual + 5} defaultValue={editing?.ano ?? anoAtual} style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
            </div>
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Local</label>
            <input name="local" type="text" required defaultValue={editing?.local} placeholder="Ex: São Paulo, SP" style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Status</label>
            <select name="status" defaultValue={editing?.status ?? "Confirmado"} style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }}>
              {STATUS_EVENTO.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {erro && <p style={{ fontSize: "12px", color: "#C0392B" }}>{erro}</p>}
          <div style={{ display: "flex", gap: "10px" }}>
            {editing && (
              <button type="button" onClick={() => setEditingId(null)} style={{ flex: "0 0 auto", background: "white", border: "1px solid #DDD", color: "#262626", padding: "12px 20px", fontWeight: 600, borderRadius: "6px", fontSize: "14px" }}>
                Cancelar
              </button>
            )}
            <button type="submit" disabled={pending} style={{ flex: 1, background: "#009B3A", color: "white", padding: "12px", fontWeight: 700, borderRadius: "6px", fontSize: "14px", opacity: pending ? 0.7 : 1 }}>
              {pending ? "Salvando..." : editing ? "Salvar alterações" : "Adicionar à agenda"}
            </button>
          </div>
        </form>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {author.eventos.map((ev) => (
            <div key={ev.id} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ background: "white", borderRadius: "10px", padding: "16px", display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ background: "#F6F6F6", border: "1px solid #E0E0E0", borderRadius: "6px", padding: "8px 14px", textAlign: "center", flexShrink: 0 }}>
                <div style={{ fontSize: "20px", fontWeight: 700, color: "#C0392B" }}>{formatEventoDia(ev.diaInicio, ev.diaFim)}</div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#666" }}>{ev.mes} {ev.ano}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>{ev.nome}</div>
                <div style={{ fontSize: "12px", color: "#666" }}>📍 {ev.local}</div>
              </div>
              <span style={chipStyle(ev.status)}>{ev.status}</span>
              <button
                onClick={() => setCompartilhando((atual) => (atual?.id === ev.id ? null : { id: ev.id, novo: false }))}
                title="Gerar link para compartilhar este evento"
                aria-expanded={compartilhando?.id === ev.id}
                style={{ background: compartilhando?.id === ev.id ? "#E3F4E9" : "white", border: "1px solid #009B3A", borderRadius: "6px", padding: "0 12px", height: "32px", fontSize: "12px", fontWeight: 700, color: "#007A2E", flexShrink: 0, cursor: "pointer", whiteSpace: "nowrap" }}
              >
                🔗 Compartilhar
              </button>
              <button onClick={() => setEditingId(ev.id)} title="Editar evento" style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", width: "32px", height: "32px", fontSize: "13px", color: "#002776", flexShrink: 0 }}>
                ✏️
              </button>
              <button onClick={() => onRemove(ev.id)} title="Remover evento" style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", width: "32px", height: "32px", fontSize: "13px", color: "#C0392B", flexShrink: 0 }}>
                ✕
              </button>
            </div>
            {compartilhando?.id === ev.id && (
              <CompartilharEvento
                id={ev.id}
                nome={ev.nome}
                quando={descreverDataEvento(ev.diaInicio, ev.diaFim, ev.mes, ev.ano)}
                local={ev.local}
                titulo={compartilhando.novo ? "Evento adicionado! Compartilhe este link" : "Link para compartilhar este evento"}
                onFechar={() => setCompartilhando(null)}
              />
            )}
            </div>
          ))}
          {author.eventos.length === 0 && (
            <div style={{ background: "white", borderRadius: "10px", padding: "32px", textAlign: "center", color: "#666", fontSize: "14px" }}>
              Você ainda não tem eventos na agenda.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { alternarMembroEquipe, criarMembroEquipe, definirSenhaMembroEquipe, excluirMembroEquipe } from "@/app/admin/actions";
import { DICA_SENHA_EQUIPE } from "@/lib/senhaEquipe";
import type { MembroEquipeRow } from "./types";

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "20px" };
const campo: React.CSSProperties = { padding: "9px 12px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" };
const botao: React.CSSProperties = { background: "#002776", color: "white", padding: "9px 16px", borderRadius: "6px", fontSize: "13px", fontWeight: 700 };
const botaoClaro: React.CSSProperties = { background: "white", border: "1px solid #002776", color: "#002776", padding: "6px 12px", borderRadius: "6px", fontSize: "12px", fontWeight: 700 };

function quando(d: Date | null): string {
  return d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nunca";
}

function Linha({ m }: { m: MembroEquipeRow }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [trocando, setTrocando] = useState(false);

  function rodar(fn: () => Promise<{ error?: string }>, ok = "") {
    setErro("");
    setAviso("");
    iniciar(async () => {
      const r = await fn();
      if (r.error) setErro(r.error);
      else {
        setAviso(ok);
        router.refresh();
      }
    });
  }

  function trocarSenha(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const form = e.currentTarget;
    rodar(async () => {
      const r = await definirSenhaMembroEquipe(m.id, fd);
      if (!r.error) {
        form.reset();
        setTrocando(false);
      }
      return r;
    }, "Senha trocada.");
  }

  return (
    <div style={{ ...card, padding: "14px 18px", display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: "220px" }}>
          <div style={{ fontWeight: 700, fontSize: "14px" }}>
            {m.nome}{" "}
            <span style={{ fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px", background: m.ativo ? "#E8F5EC" : "#EEE", color: m.ativo ? "#0B5D2A" : "#666" }}>{m.ativo ? "ATIVA" : "DESATIVADA"}</span>
          </div>
          <div style={{ fontSize: "12px", color: "#666" }}>{m.email} · último acesso: {quando(m.ultimoAcessoEm)}</div>
        </div>
        <button type="button" disabled={pendente} style={botaoClaro} onClick={() => setTrocando((v) => !v)}>Trocar senha</button>
        <button type="button" disabled={pendente} style={botaoClaro} onClick={() => rodar(() => alternarMembroEquipe(m.id, !m.ativo), m.ativo ? "Conta desativada." : "Conta ativada.")}>
          {m.ativo ? "Desativar" : "Ativar"}
        </button>
        <button
          type="button"
          disabled={pendente}
          style={{ ...botaoClaro, borderColor: "#C0392B", color: "#C0392B" }}
          onClick={() => window.confirm(`Excluir a conta de ${m.nome}? Isso não pode ser desfeito.`) && rodar(() => excluirMembroEquipe(m.id))}
        >
          Excluir
        </button>
      </div>
      {trocando && (
        <form onSubmit={trocarSenha} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input name="senha" type="password" required autoComplete="new-password" placeholder="Nova senha" title={DICA_SENHA_EQUIPE} style={{ ...campo, flex: "1 1 240px" }} />
          <button type="submit" disabled={pendente} style={botao}>Salvar senha</button>
        </form>
      )}
      {trocando && <div style={{ fontSize: "12px", color: "#666" }}>{DICA_SENHA_EQUIPE}</div>}
      {erro && <div role="alert" style={{ fontSize: "12px", color: "#A93226" }}>{erro}</div>}
      {aviso && <div role="status" style={{ fontSize: "12px", color: "#0B5D2A" }}>{aviso}</div>}
    </div>
  );
}

export default function AdminEquipeView({ membros }: { membros: MembroEquipeRow[] }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");

  function criar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    const fd = new FormData(e.currentTarget);
    const form = e.currentTarget;
    iniciar(async () => {
      const r = await criarMembroEquipe(fd);
      if (r.error) setErro(r.error);
      else {
        form.reset();
        router.refresh();
      }
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={card}>
        <div style={{ fontWeight: 700, color: "#002776", marginBottom: "6px" }}>Acesso da equipe</div>
        <p style={{ fontSize: "13px", color: "#666", marginBottom: "14px", lineHeight: 1.5 }}>
          Contas com login próprio em <b>/equipe</b>, separado do painel admin. A pessoa só vê os pedidos de impressão (consulta e download dos arquivos), sem
          nenhum dado de receita, contratos ou autores. Passe o e-mail e a senha a ela por um canal seguro.
        </p>
        <a href="/equipe" target="_blank" rel="noopener" style={{ ...botaoClaro, display: "inline-block", marginBottom: "14px", textDecoration: "none" }}>
          Ver como a equipe ↗
        </a>
        <form onSubmit={criar} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input name="nome" required placeholder="Nome" style={{ ...campo, flex: "1 1 160px" }} />
          <input name="email" type="email" required placeholder="E-mail" style={{ ...campo, flex: "1 1 200px" }} />
          <input name="senha" type="password" required autoComplete="new-password" placeholder="Senha" title={DICA_SENHA_EQUIPE} style={{ ...campo, flex: "1 1 200px" }} />
          <button type="submit" disabled={pendente} style={botao}>{pendente ? "Criando..." : "Criar conta"}</button>
        </form>
        <div style={{ fontSize: "12px", color: "#666", marginTop: "8px" }}>{DICA_SENHA_EQUIPE}</div>
        {erro && <div role="alert" style={{ fontSize: "12px", color: "#A93226", marginTop: "8px" }}>{erro}</div>}
      </div>
      {membros.map((m) => (
        <Linha key={m.id} m={m} />
      ))}
      {membros.length === 0 && <div style={{ ...card, textAlign: "center", color: "#666", fontSize: "14px" }}>Nenhuma conta da equipe criada ainda.</div>}
    </div>
  );
}

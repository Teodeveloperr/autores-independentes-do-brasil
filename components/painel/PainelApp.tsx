"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { logout } from "@/app/painel/actions";
import { firstName, initials } from "@/lib/format";
import { perfilHref } from "@/lib/slug";
import type { AuthorWithRelations, DadosBienalPainel, DadosBienalNacionalPainel, DadosEditoraPainel, PainelView, PedidoImpressaoResumo } from "./types";
import EditoraAutoresView from "./EditoraAutoresView";
import EditoraDashboardView from "./EditoraDashboardView";
import BienalView from "./BienalView";
import BienalNacionalView from "./BienalNacionalView";
import ImprimirView from "./ImprimirView";
import DashboardView from "./DashboardView";
import PerfilView from "./PerfilView";
import LivrosView from "./LivrosView";
import PedidosView from "./PedidosView";
import EventosView from "./EventosView";
import GaleriaView from "./GaleriaView";
import MensagensView from "./MensagensView";
import ChatComunidadeView from "./ChatComunidadeView";
import AvaliacoesView from "./AvaliacoesView";
import VendasView from "./VendasView";
import PortfolioView from "./PortfolioView";
import DivulgacaoView from "./DivulgacaoView";
import ConfiguracoesView from "./ConfiguracoesView";
import AgradecimentoGrupoPopup from "./AgradecimentoGrupoPopup";
import { PLANO_EDITORA_PREMIUM, descontoImpressaoPercentual } from "@/lib/plans";

const sidebarBtn = (active: boolean): React.CSSProperties => ({
  display: "flex",
  gap: "10px",
  alignItems: "center",
  width: "100%",
  textAlign: "left",
  padding: "10px 12px",
  borderRadius: "6px",
  fontSize: "14px",
  fontWeight: active ? 700 : 500,
  background: active ? "#009B3A" : "transparent",
  color: "white",
});

export default function PainelApp({
  author,
  temSenha,
  mercadoPagoStatus,
  siteUrl,
  previaUrl,
  maxVisualizacoesGlobal,
  bienal,
  bienalNacional,
  editora,
  pedidosImpressao,
  kitsPendentes,
  abaInicial,
}: {
  kitsPendentes: Array<{ token: string; nome: string; numero: number }>;
  abaInicial?: PainelView;
  bienal: DadosBienalPainel | null;
  bienalNacional: DadosBienalNacionalPainel | null;
  editora: DadosEditoraPainel | null;
  pedidosImpressao: PedidoImpressaoResumo[];
  author: AuthorWithRelations;
  temSenha: boolean;
  mercadoPagoStatus?: string;
  siteUrl: string;
  previaUrl: string | null;
  maxVisualizacoesGlobal: number;
}) {
  const [view, setView] = useState<PainelView>(abaInicial ?? "dash");

  // Editora Parceira: menu enxuto (sem livros, vendas, pedidos, galeria, agenda etc.), mantendo "Imprimir meu livro".
  // (A Editora Premium também tem a tela de autores, mas mantém o menu completo porque vende livros.)
  const menuEditora = editora !== null && author.plano !== PLANO_EDITORA_PREMIUM;
  const unreadCount = author.conversas.filter((c) => c.unread).length;
  const nome = author.nome || "Autor(a)";

  return (
    <div className="app-shell" style={{ display: "flex", minHeight: "100vh", background: "#F6F6F6" }}>
      <AgradecimentoGrupoPopup mostrar={!author.agradecimentoGrupoWhatsappVisto} plano={author.plano} />
      <aside className="app-sidebar" style={{ flex: "0 0 250px", background: "#002776", color: "white", padding: "24px 16px", display: "flex", flexDirection: "column", gap: "6px" }}>
        <Link href="/" style={{ marginBottom: "20px", display: "block" }}>
          <Image src="/logo.png" alt="Logo" width={200} height={56} style={{ height: "56px", width: "100%", objectFit: "contain", background: "white", borderRadius: "8px", padding: "6px" }} />
        </Link>
        <button onClick={() => setView("dash")} style={sidebarBtn(view === "dash")}>📊 Dashboard</button>
        <button onClick={() => setView("perfil")} style={sidebarBtn(view === "perfil")}>👤 Meu Perfil</button>
        {!menuEditora && <button onClick={() => setView("divulgacao")} style={sidebarBtn(view === "divulgacao")}>📣 Divulgar meu perfil</button>}
        {!menuEditora && <button onClick={() => setView("livros")} style={sidebarBtn(view === "livros")}>📚 Meus Livros</button>}
        {author.status === "ativo" && (
          <button onClick={() => setView("imprimir")} style={sidebarBtn(view === "imprimir")}>
            🖨️ Imprimir meu livro
            <span style={{ background: "#FFDF00", color: "#002776", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 700, marginLeft: "auto" }}>novo</span>
          </button>
        )}
        {!menuEditora && <button onClick={() => setView("pedidos")} style={sidebarBtn(view === "pedidos")}>📋 Pedidos</button>}
        {!menuEditora && author.plano !== "Iniciante" && (
          <button onClick={() => setView("vendas")} style={sidebarBtn(view === "vendas")}>💰 Vendas e Relatórios</button>
        )}
        {bienal && (
          <button onClick={() => setView("bienal")} style={sidebarBtn(view === "bienal")}>
            🎟️ Bienal Rio 2027
            {!bienal.reserva && (
              <span style={{ background: "#FFDF00", color: "#002776", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 700, marginLeft: "auto" }}>escolher</span>
            )}
          </button>
        )}
        {bienalNacional && (
          <button onClick={() => setView("bienal")} style={sidebarBtn(view === "bienal")}>
            🎟️ Minhas bienais
            {bienalNacional.reservas.length === 0 && (
              <span style={{ background: "#FFDF00", color: "#002776", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 700, marginLeft: "auto" }}>escolher</span>
            )}
          </button>
        )}
        {editora && (
          <button onClick={() => setView("editora")} style={sidebarBtn(view === "editora")}>
            🏛️ Autores da editora
            <span style={{ background: "#FFDF00", color: "#002776", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 700, marginLeft: "auto" }}>
              {editora.autores.length}/{editora.limiteAutores}
            </span>
          </button>
        )}
        {!menuEditora && <button onClick={() => setView("galeria")} style={sidebarBtn(view === "galeria")}>🖼️ Galeria de Fotos</button>}
        {!menuEditora && <button onClick={() => setView("eventos")} style={sidebarBtn(view === "eventos")}>📅 Eventos</button>}
        <button onClick={() => setView("mensagens")} style={sidebarBtn(view === "mensagens")}>
          💬 Mensagens
          {unreadCount > 0 && (
            <span style={{ background: "#FFDF00", color: "#002776", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 700, marginLeft: "auto" }}>
              {unreadCount}
            </span>
          )}
        </button>
        <button onClick={() => setView("chat")} style={sidebarBtn(view === "chat")}>🗨️ Chat da Comunidade</button>
        {!menuEditora && <button onClick={() => setView("avaliacoes")} style={sidebarBtn(view === "avaliacoes")}>⭐ Avaliações</button>}
        {!menuEditora && <button onClick={() => setView("portfolio")} style={sidebarBtn(view === "portfolio")}>📄 Portfólio</button>}
        <button onClick={() => setView("configuracoes")} style={sidebarBtn(view === "configuracoes")}>⚙️ Configurações</button>
        <button
          onClick={() => logout()}
          style={{ display: "flex", gap: "10px", alignItems: "center", padding: "10px 12px", color: "white", fontSize: "14px", fontWeight: 600, marginTop: "12px", background: "transparent", width: "100%", textAlign: "left" }}
        >
          ➜ Sair
        </button>
        <div className="app-sidebar-promo" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.2)", padding: "20px 16px", borderRadius: "8px", marginTop: "20px", textAlign: "center" }}>
          <div style={{ fontWeight: 700, marginBottom: "8px", color: "#FFDF00" }}>Você faz parte de algo maior!</div>
          <p style={{ fontSize: "13px", lineHeight: 1.5, marginBottom: "16px" }}>Juntos, fortalecemos a literatura independente.</p>
          <Link href="/assinatura" style={{ display: "block", background: "#FFDF00", color: "#002776", padding: "8px 16px", fontWeight: 700, borderRadius: "4px", fontSize: "13px" }}>
            Ver planos →
          </Link>
        </div>
      </aside>

      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <div className="app-topbar" style={{ background: "white", padding: "16px 32px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E0E0E0", gap: "16px", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: "20px", fontWeight: 700, color: "#002776" }}>Olá, {firstName(nome)}! 👋</div>
            <div style={{ fontSize: "13px", color: "#666" }}>Bem-vindo(a) ao seu painel. Veja o que está acontecendo hoje.</div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            <input type="text" placeholder="🔍 Buscar no painel..." className="mobile-hide-search" style={{ padding: "10px 16px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px", width: "220px" }} />
            <Link href="/" style={{ border: "1px solid #DDD", padding: "10px 16px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, color: "#002776" }}>
              Ver site público ↗
            </Link>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", borderLeft: "1px solid #E0E0E0", paddingLeft: "16px" }}>
              <div
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  color: "#002776",
                  fontSize: "14px",
                  flexShrink: 0,
                  background: author.fotoUrl ? `center / cover no-repeat url(${author.fotoUrl})` : "#E0E0E0",
                }}
              >
                {!author.fotoUrl && initials(nome)}
              </div>
              <div>
                <div style={{ fontSize: "13px", fontWeight: 700 }}>{nome}</div>
                <Link href={perfilHref(author)} style={{ fontSize: "12px", color: "#666" }}>Ver perfil público ▾</Link>
              </div>
            </div>
          </div>
        </div>

        <div className="section-pad-md" style={{ padding: "28px 32px", flex: 1, minWidth: 0 }}>
          {mercadoPagoStatus === "conectado" && (
            <div style={{ background: "#E3F4E9", color: "#009B3A", padding: "14px 18px", borderRadius: "8px", marginBottom: "20px", fontSize: "13px" }}>
              ✅ Conta do Mercado Pago conectada com sucesso! Suas vendas de livros agora caem direto na sua conta.
            </div>
          )}
          {mercadoPagoStatus === "erro" && (
            <div style={{ background: "#FDEDEC", color: "#C0392B", padding: "14px 18px", borderRadius: "8px", marginBottom: "20px", fontSize: "13px" }}>
              ❌ Não foi possível conectar sua conta do Mercado Pago. Tente novamente em Configurações.
            </div>
          )}
          {view === "dash" && menuEditora && editora && <EditoraDashboardView author={author} editora={editora} onNavigate={setView} />}
          {view === "dash" && !menuEditora && <DashboardView author={author} onNavigate={setView} maxVisualizacoesGlobal={maxVisualizacoesGlobal} />}
          {view === "perfil" && <PerfilView author={author} />}
          {view === "livros" && <LivrosView author={author} />}
          {view === "imprimir" && <ImprimirView descontoPercentual={descontoImpressaoPercentual(author.plano, author.status)} authorId={author.id} pedidos={pedidosImpressao} kitsPendentes={kitsPendentes}nomeInicial={author.nome ?? ""} emailInicial={author.email ?? ""} />}
          {view === "pedidos" && <PedidosView author={author} />}
          {view === "eventos" && <EventosView author={author} />}
          {view === "bienal" && (bienalNacional ? <BienalNacionalView dados={bienalNacional} /> : <BienalView plano={author.plano} bienal={bienal} />)}
          {view === "editora" && editora && <EditoraAutoresView dados={editora} />}
          {view === "galeria" && <GaleriaView author={author} />}
          {view === "mensagens" && <MensagensView author={author} />}
          {view === "chat" && <ChatComunidadeView authorId={author.id} />}
          {view === "avaliacoes" && <AvaliacoesView author={author} />}
          {view === "vendas" && <VendasView author={author} />}
          {view === "portfolio" && <PortfolioView author={author} />}
          {view === "divulgacao" && <DivulgacaoView author={author} siteUrl={siteUrl} previaUrl={previaUrl} onNavigate={setView} />}
          {view === "configuracoes" && <ConfiguracoesView author={author} temSenha={temSenha} />}
        </div>

        <div style={{ padding: "16px 32px", borderTop: "1px solid #E0E0E0", display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#999" }}>
          <span>© 2026 Autores Independentes do Brasil. Todos os direitos reservados.</span>
          <span style={{ display: "flex", gap: "16px" }}>
            <Link href="/termos-de-uso" style={{ color: "#999" }}>Termos de uso</Link>
            <Link href="/politica-de-privacidade" style={{ color: "#999" }}>Política de privacidade</Link>
          </span>
        </div>
      </main>
    </div>
  );
}

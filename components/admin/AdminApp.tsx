"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { adminLogout } from "@/app/admin/actions";
import type { AdminView, Article, AuthorWithCount, CollectiveEvent, CollectiveGalleryPhoto, Opportunity, ReviewWithAuthor, OrderWithAuthor, OrderComReceita, SubscriptionPaymentRow, TalkShowVideo, ContratoAdminRow, ContratoSergipeAdminRow, ContratoPernambucoAdminRow, ContratoCearaAdminRow, MembroEquipeRow, PremiumPlusBienalRow, AcessoEbookAdminRow, EbookAdminRow, PedidoImpressaoAdminRow, PedidoKitAdminRow, InscricaoPremioRow, InscricaoPremioNacionalRow, LeadEbookRow, ConviteArtigoRow, AvisoAdminRow } from "./types";
import AdminPremioView from "./AdminPremioView";
import AdminPremioNacionalView from "./AdminPremioNacionalView";
import AdminLeadsView from "./AdminLeadsView";
import AdminAgendaView from "./AdminAgendaView";
import AdminOportunidadesView from "./AdminOportunidadesView";
import AdminGaleriaView from "./AdminGaleriaView";
import AdminAutoresView from "./AdminAutoresView";
import AdminBlogView from "./AdminBlogView";
import AdminTalkShowView from "./AdminTalkShowView";
import AdminChatView from "./AdminChatView";
import AdminAvaliacoesView from "./AdminAvaliacoesView";
import AdminPedidosView from "./AdminPedidosView";
import AdminReceitaView from "./AdminReceitaView";
import AdminContratosView from "./AdminContratosView";
import AdminContratosSergipeView from "./AdminContratosSergipeView";
import AdminContratosPernambucoView from "./AdminContratosPernambucoView";
import AdminContratosCearaView from "./AdminContratosCearaView";
import AdminAvisosView from "./AdminAvisosView";
import AdminEbooksView from "./AdminEbooksView";
import AdminImpressaoView from "./AdminImpressaoView";
import AdminSegurancaView from "./AdminSegurancaView";
import AdminEquipeView from "./AdminEquipeView";
import AdminConfiguracoesView from "./AdminConfiguracoesView";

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

export default function AdminApp({
  eventos,
  oportunidades,
  fotos,
  autores,
  artigos,
  talkShowVideos,
  avaliacoes,
  pedidos,
  pedidosReceita,
  assinaturaPagamentos,
  saldoAsaasCentavos,
  contratos,
  contratosSergipe,
  contratosPernambuco,
  contratosCeara,
  membrosEquipe,
  assinaturaContratada,
  premiumPlusBienal,
  acessosEbook,
  ebooks,
  pedidosImpressao,
  pedidosKit,
  inscricoesPremio,
  inscricoesPremioNacional,
  leadsEbook,
  convitesArtigo,
  avisos,
  totpEnabled,
  premiumPlusPixKey,
  premiumPlusPixKeyType,
  visitasHoje,
  visitasMes,
}: {
  eventos: CollectiveEvent[];
  oportunidades: Opportunity[];
  fotos: CollectiveGalleryPhoto[];
  autores: AuthorWithCount[];
  artigos: Article[];
  talkShowVideos: TalkShowVideo[];
  avaliacoes: ReviewWithAuthor[];
  pedidos: OrderWithAuthor[];
  pedidosReceita: OrderComReceita[];
  assinaturaPagamentos: SubscriptionPaymentRow[];
  saldoAsaasCentavos: number | null;
  contratos: ContratoAdminRow[];
  contratosSergipe: ContratoSergipeAdminRow[];
  contratosPernambuco: ContratoPernambucoAdminRow[];
  contratosCeara: ContratoCearaAdminRow[];
  membrosEquipe: MembroEquipeRow[];
  assinaturaContratada: string | null;
  premiumPlusBienal: PremiumPlusBienalRow[];
  acessosEbook: AcessoEbookAdminRow[];
  ebooks: EbookAdminRow[];
  pedidosImpressao: PedidoImpressaoAdminRow[];
  inscricoesPremio: InscricaoPremioRow[];
  inscricoesPremioNacional: InscricaoPremioNacionalRow[];
  leadsEbook: LeadEbookRow[];
  convitesArtigo: ConviteArtigoRow[];
  avisos: AvisoAdminRow[];
  pedidosKit: PedidoKitAdminRow[];
  totpEnabled: boolean;
  premiumPlusPixKey: string | null;
  premiumPlusPixKeyType: string | null;
  visitasHoje: number;
  visitasMes: number;
}) {
  const [view, setView] = useState<AdminView>("dash");
  const totalLivros = autores.reduce((sum, a) => sum + a._count.books, 0);
  // Pedidos de impressão que ainda ninguém da equipe tratou (situação "Enviado").
  // Artigos de colaboradores esperando a aprovação do admin.
  const artigosPendentes = artigos.filter((a) => a.status === "pendente").length;
  const novosImpressao = pedidosImpressao.filter((p) => p.status === "enviado").length;

  // Só as inscrições efetivas (Pix com comprovante ou cartão pago) entram na contagem do menu.
  const inscricoesEfetivasPremio = inscricoesPremio.filter((i) => i.pagamentoStatus === "comprovante" || i.pagamentoStatus === "pago").length;
  const inscricoesEfetivasPremioNacional = inscricoesPremioNacional.filter((i) => i.pagamentoStatus === "pago").length;

  return (
    <div className="app-shell" style={{ display: "flex", minHeight: "100vh", background: "#F6F6F6" }}>
      <aside className="app-sidebar" style={{ flex: "0 0 250px", background: "#262626", color: "white", padding: "24px 16px", display: "flex", flexDirection: "column", gap: "6px" }}>
        <Link href="/" style={{ marginBottom: "20px", display: "block" }}>
          <Image src="/logo.png" alt="Logo" width={200} height={56} style={{ height: "56px", width: "100%", objectFit: "contain", background: "white", borderRadius: "8px", padding: "6px" }} />
        </Link>
        <div style={{ fontSize: "11px", fontWeight: 700, color: "#FFDF00", letterSpacing: "0.5px", padding: "0 12px", marginBottom: "8px" }}>
          PAINEL ADMINISTRATIVO
        </div>
        <button onClick={() => setView("dash")} style={sidebarBtn(view === "dash")}>📊 Visão geral</button>
        <button onClick={() => setView("avisos")} style={sidebarBtn(view === "avisos")}>
          🔔 Avisos
          {avisos.some((a) => !a.lidoEm) && (
            <span style={{ marginLeft: "auto", background: "#C0392B", color: "white", fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px" }}>{avisos.filter((a) => !a.lidoEm).length}</span>
          )}
        </button>
        <button onClick={() => setView("agenda")} style={sidebarBtn(view === "agenda")}>📅 Agenda do Coletivo</button>
        <button onClick={() => setView("oportunidades")} style={sidebarBtn(view === "oportunidades")}>🚀 Oportunidades</button>
        <button onClick={() => setView("galeria")} style={sidebarBtn(view === "galeria")}>🖼️ Galeria do Coletivo</button>
        <button onClick={() => setView("blog")} style={sidebarBtn(view === "blog")}>
          📝 Blog do Coletivo
          {artigosPendentes > 0 && (
            <span style={{ marginLeft: "auto", background: "#FFDF00", color: "#002776", fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px" }}>{artigosPendentes}</span>
          )}
        </button>
        <button onClick={() => setView("talkshow")} style={sidebarBtn(view === "talkshow")}>🎙️ Talk Show / Conteúdos</button>
        <button onClick={() => setView("chat")} style={sidebarBtn(view === "chat")}>🗨️ Chat da Comunidade</button>
        <button onClick={() => setView("autores")} style={sidebarBtn(view === "autores")}>✍️ Autores</button>
        <button onClick={() => setView("avaliacoes")} style={sidebarBtn(view === "avaliacoes")}>⭐ Avaliações</button>
        <button onClick={() => setView("pedidos")} style={sidebarBtn(view === "pedidos")}>📋 Pedidos</button>
        <button onClick={() => setView("receita")} style={sidebarBtn(view === "receita")}>💰 Receita</button>
        <button onClick={() => setView("contratos")} style={sidebarBtn(view === "contratos")}>📑 Contratos</button>
        <button onClick={() => setView("contratos-sergipe")} style={sidebarBtn(view === "contratos-sergipe")}>📑 Contratos Sergipe</button>
        <button onClick={() => setView("contratos-pernambuco")} style={sidebarBtn(view === "contratos-pernambuco")}>📑 Contratos Pernambuco</button>
        <button onClick={() => setView("contratos-ceara")} style={sidebarBtn(view === "contratos-ceara")}>📑 Contratos Ceará</button>
        <button onClick={() => setView("ebooks")} style={sidebarBtn(view === "ebooks")}>📖 E-books</button>
        <button onClick={() => setView("impressao")} style={sidebarBtn(view === "impressao")}>
          🖨️ Impressão e kits
          {novosImpressao > 0 && (
            <span style={{ marginLeft: "auto", background: "#FFDF00", color: "#002776", fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px" }}>{novosImpressao}</span>
          )}
        </button>
        <button onClick={() => setView("premio")} style={sidebarBtn(view === "premio")}>
          🏆 Prêmio literário
          {inscricoesEfetivasPremio > 0 && (
            <span style={{ marginLeft: "auto", background: "#FFDF00", color: "#002776", fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px" }}>{inscricoesEfetivasPremio}</span>
          )}
        </button>
        <button onClick={() => setView("premio-nacional")} style={sidebarBtn(view === "premio-nacional")}>
          📚 Prêmio Nacional 2027
          {inscricoesEfetivasPremioNacional > 0 && (
            <span style={{ marginLeft: "auto", background: "#FFDF00", color: "#002776", fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px" }}>{inscricoesEfetivasPremioNacional}</span>
          )}
        </button>
        <button onClick={() => setView("leads")} style={sidebarBtn(view === "leads")}>
          📥 Leads do e-book
          {leadsEbook.length > 0 && (
            <span style={{ marginLeft: "auto", background: "#FFDF00", color: "#002776", fontSize: "11px", fontWeight: 700, padding: "1px 8px", borderRadius: "10px" }}>{leadsEbook.length}</span>
          )}
        </button>
        <button onClick={() => setView("equipe")} style={sidebarBtn(view === "equipe")}>👥 Equipe</button>
        <button onClick={() => setView("seguranca")} style={sidebarBtn(view === "seguranca")}>🔐 Segurança</button>
        <button onClick={() => setView("configuracoes")} style={sidebarBtn(view === "configuracoes")}>⚙️ Configurações</button>
        <button
          onClick={() => adminLogout()}
          style={{ display: "flex", gap: "10px", alignItems: "center", padding: "10px 12px", color: "white", fontSize: "14px", fontWeight: 600, marginTop: "12px", background: "transparent" }}
        >
          ➜ Sair
        </button>
      </aside>

      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <div style={{ background: "white", padding: "16px 32px", borderBottom: "1px solid #E0E0E0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: "20px", fontWeight: 700, color: "#002776" }}>Administração do coletivo</div>
            <div style={{ fontSize: "13px", color: "#666" }}>Gerencie a agenda, a galeria, o blog e acompanhe os autores da plataforma.</div>
          </div>
          <Link href="/" style={{ border: "1px solid #DDD", padding: "10px 16px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, color: "#002776", flexShrink: 0 }}>
            Ver site público ↗
          </Link>
        </div>

        <div className="section-pad-md" style={{ padding: "28px 32px", flex: 1, minWidth: 0 }}>
          {view === "dash" && (
            <div>
              {!totpEnabled && (
                <div style={{ background: "white", borderRadius: "10px", padding: "20px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontWeight: 700, color: "#002776", marginBottom: "4px" }}>🔐 Autenticação em duas etapas</div>
                    <div style={{ fontSize: "13px", color: "#666" }}>Sua conta de administrador ainda usa só senha. Ative a verificação em duas etapas pra proteger o acesso.</div>
                  </div>
                  <button onClick={() => setView("seguranca")} style={{ background: "#002776", color: "white", padding: "10px 20px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, flexShrink: 0 }}>
                    Ativar agora
                  </button>
                </div>
              )}
              <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "20px", marginBottom: "28px" }}>
                <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>👀 Visitas hoje</div>
                  <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{visitasHoje}</div>
                  <div style={{ fontSize: "11px", color: "#999", marginTop: "2px" }}>{visitasMes} este mês</div>
                </div>
                <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>✍️ Autores cadastrados</div>
                  <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{autores.length}</div>
                </div>
                <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>📚 Livros publicados</div>
                  <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{totalLivros}</div>
                </div>
                <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>📅 Eventos na agenda</div>
                  <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{eventos.length}</div>
                </div>
                <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>🖼️ Fotos na galeria</div>
                  <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{fotos.length}</div>
                </div>
                <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>📝 Artigos no blog</div>
                  <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{artigos.filter((a) => a.status === "publicado").length}</div>
                </div>
              </div>
              <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                <div style={{ background: "white", borderRadius: "10px", padding: "24px" }}>
                  <div style={{ fontWeight: 700, color: "#002776", marginBottom: "16px" }}>Ações rápidas</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <button onClick={() => setView("agenda")} style={{ display: "flex", gap: "8px", alignItems: "center", background: "white", border: "1px solid #DDD", borderRadius: "6px", padding: "10px 12px", fontSize: "13px", fontWeight: 600, textAlign: "left" }}>
                      📅 Adicionar evento à agenda do coletivo
                    </button>
                    <button onClick={() => setView("galeria")} style={{ display: "flex", gap: "8px", alignItems: "center", background: "white", border: "1px solid #DDD", borderRadius: "6px", padding: "10px 12px", fontSize: "13px", fontWeight: 600, textAlign: "left" }}>
                      🖼️ Adicionar foto à galeria do coletivo
                    </button>
                    <button onClick={() => setView("blog")} style={{ display: "flex", gap: "8px", alignItems: "center", background: "white", border: "1px solid #DDD", borderRadius: "6px", padding: "10px 12px", fontSize: "13px", fontWeight: 600, textAlign: "left" }}>
                      📝 Publicar artigo no blog
                    </button>
                    <button onClick={() => setView("autores")} style={{ display: "flex", gap: "8px", alignItems: "center", background: "white", border: "1px solid #DDD", borderRadius: "6px", padding: "10px 12px", fontSize: "13px", fontWeight: 600, textAlign: "left" }}>
                      ✍️ Ver autores cadastrados
                    </button>
                  </div>
                </div>
                <div style={{ background: "white", borderRadius: "10px", padding: "24px" }}>
                  <div style={{ fontWeight: 700, color: "#002776", marginBottom: "16px" }}>Próximos eventos do coletivo</div>
                  {eventos.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      {eventos.slice(0, 3).map((ev) => (
                        <div key={ev.id} style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                          <div style={{ background: "#F6F6F6", border: "1px solid #E0E0E0", borderRadius: "6px", padding: "6px 10px", textAlign: "center", flexShrink: 0 }}>
                            <div style={{ fontSize: "16px", fontWeight: 700, color: "#C0392B" }}>{ev.dia}</div>
                            <div style={{ fontSize: "10px", fontWeight: 700, color: "#666" }}>{ev.mes}/{ev.ano}</div>
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: "13px" }}>{ev.nome}</div>
                            <div style={{ fontSize: "11px", color: "#666" }}>📍 {ev.local}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: "13px", color: "#666" }}>Nenhum evento cadastrado ainda.</p>
                  )}
                </div>
              </div>
            </div>
          )}
          {view === "agenda" && <AdminAgendaView eventos={eventos} />}
          {view === "oportunidades" && <AdminOportunidadesView oportunidades={oportunidades} />}
          {view === "galeria" && <AdminGaleriaView fotos={fotos} />}
          {view === "blog" && <AdminBlogView artigos={artigos} convites={convitesArtigo} />}
          {view === "talkshow" && <AdminTalkShowView videos={talkShowVideos} />}
          {view === "chat" && <AdminChatView />}
          {view === "autores" && <AdminAutoresView autores={autores} />}
          {view === "avaliacoes" && <AdminAvaliacoesView avaliacoes={avaliacoes} />}
          {view === "pedidos" && <AdminPedidosView pedidos={pedidos} />}
          {view === "receita" && (
            <AdminReceitaView
              pedidos={pedidosReceita}
              assinaturaPagamentos={assinaturaPagamentos}
              saldoAsaasCentavos={saldoAsaasCentavos}
              chaveParceiroConfigurada={Boolean(premiumPlusPixKey && premiumPlusPixKeyType)}
            />
          )}
          {view === "contratos-sergipe" && <AdminContratosSergipeView contratos={contratosSergipe} />}
          {view === "contratos-pernambuco" && <AdminContratosPernambucoView contratos={contratosPernambuco} />}
          {view === "contratos-ceara" && <AdminContratosCearaView contratos={contratosCeara} />}
          {view === "contratos" && <AdminContratosView contratos={contratos} assinaturaContratada={assinaturaContratada} premiumPlusBienal={premiumPlusBienal} />}
          {view === "ebooks" && <AdminEbooksView acessos={acessosEbook} ebooks={ebooks} />}
          {view === "impressao" && <AdminImpressaoView pedidosImpressao={pedidosImpressao} pedidosKit={pedidosKit} />}
          {view === "premio" && <AdminPremioView inscricoes={inscricoesPremio} />}
          {view === "premio-nacional" && <AdminPremioNacionalView inscricoes={inscricoesPremioNacional} />}
          {view === "leads" && <AdminLeadsView leads={leadsEbook} />}
          {view === "avisos" && <AdminAvisosView avisos={avisos} />}
          {view === "equipe" && <AdminEquipeView membros={membrosEquipe} />}
          {view === "seguranca" && <AdminSegurancaView totpEnabled={totpEnabled} />}
          {view === "configuracoes" && <AdminConfiguracoesView premiumPlusPixKey={premiumPlusPixKey} premiumPlusPixKeyType={premiumPlusPixKeyType} />}
        </div>
      </main>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { complementarLeadEbook, pedirEbookGuia, type ResultadoPedidoEbook } from "@/app/blog/ebook-actions";
import {
  EBOOK_GUIA,
  GENEROS,
  OPCOES_COMO_CONHECEU,
  OPCOES_DIFICULDADE,
  OPCOES_ETAPA,
  OPCOES_FORMA_PUBLICACAO,
  OPCOES_LIVROS_PUBLICADOS,
  PERFIS_LEAD,
  UFS,
  validarLeadEbook,
  type RespostasExtrasLead,
} from "@/lib/ebookLead";
import { INSTAGRAM_URL, InstagramGlifo } from "@/components/InstagramIcone";

// Pop-up de captação do e-book gratuito: pede nome, e-mail, WhatsApp e PERFIL (autor, ilustrador, leitor...), libera o download e,
// para autores e profissionais do livro, também o link do grupo do coletivo. Depois, uma segunda tela opcional com perguntas
// para conhecer melhor a pessoa. Abre sozinho em TODA visita à home, 2 segundos depois da entrada: não guarda nada no navegador
// para "lembrar" que a pessoa fechou ou já baixou (decisão do negócio: máxima captação).

// Anti-robô (Cloudflare Turnstile). O widget "automático" só se monta nos campos que já existem quando o script
// carrega: o pop-up nasce depois (e a home já carregou o script), então aqui o widget é montado de forma explícita,
// assim que o pop-up abre.
type TurnstileApi = {
  render: (el: HTMLElement, opcoes: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
const turnstileApi = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;
const SITE_KEY_TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

const campo: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "14px", background: "white" };
const rotulo: React.CSSProperties = { display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px", color: "#262626" };

/** Lista suspensa simples para as perguntas da segunda tela. */
function Pergunta({ id, texto, valor, opcoes, onChange, vazio = "Escolha..." }: { id: string; texto: string; valor: string; opcoes: readonly string[]; onChange: (v: string) => void; vazio?: string }) {
  return (
    <div>
      <label htmlFor={id} style={rotulo}>{texto}</label>
      <select id={id} value={valor} onChange={(ev) => onChange(ev.target.value)} style={campo}>
        <option value="">{vazio}</option>
        {opcoes.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

export function EbookLeadPopup({ origem, automatico = true, esperaMs = 2000 }: { origem: string; automatico?: boolean; esperaMs?: number }) {
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState({ nome: "", email: "", whatsapp: "", perfil: "", aceite: false, detalhe: "" });
  // Segundo pop-up, por cima do primeiro: o convite para o grupo (só para quem tem direito a ele).
  const [grupoAberto, setGrupoAberto] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  // Resposta do servidor depois do cadastro: troca o formulário pela tela de "tudo certo" (download + grupo).
  const [resultado, setResultado] = useState<ResultadoPedidoEbook | null>(null);
  // Segunda tela (opcional).
  const [extras, setExtras] = useState<RespostasExtrasLead>({});
  const [extrasEnviando, setExtrasEnviando] = useState(false);
  const [extrasErro, setExtrasErro] = useState("");
  const [extrasOk, setExtrasOk] = useState(false);
  const botaoFecharRef = useRef<HTMLButtonElement>(null);
  const caixaTurnstileRef = useRef<HTMLDivElement>(null);
  const tokenTurnstileRef = useRef<string | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  const fechar = useCallback(() => setAberto(false), []);

  // Abre sozinho depois de alguns segundos, a cada vez que a página é aberta.
  useEffect(() => {
    if (!automatico) return;
    const t = window.setTimeout(() => setAberto(true), esperaMs);
    return () => window.clearTimeout(t);
  }, [automatico, esperaMs]);

  // Monta o anti-robô quando o pop-up abre (espera o script da Cloudflare, se ainda não carregou).
  useEffect(() => {
    if (!aberto || resultado || !SITE_KEY_TURNSTILE) return;
    let cancelado = false;
    let tentativas = 0;
    let timer: number | undefined;
    const montar = () => {
      if (cancelado) return;
      const api = turnstileApi();
      if (api && caixaTurnstileRef.current) {
        try {
          widgetIdRef.current = api.render(caixaTurnstileRef.current, {
            sitekey: SITE_KEY_TURNSTILE,
            callback: (token: string) => { tokenTurnstileRef.current = token; },
            "expired-callback": () => { tokenTurnstileRef.current = null; },
            "error-callback": () => { tokenTurnstileRef.current = null; },
          });
        } catch (err) {
          console.error("[ebook-lead] Falha ao montar o anti-robô:", err);
        }
        return;
      }
      if (tentativas++ < 75) timer = window.setTimeout(montar, 200);
    };
    montar();
    return () => {
      cancelado = true;
      window.clearTimeout(timer);
      try {
        if (widgetIdRef.current) turnstileApi()?.remove(widgetIdRef.current);
      } catch {
        /* widget já removido */
      }
      widgetIdRef.current = null;
      tokenTurnstileRef.current = null;
    };
  }, [aberto, resultado]);

  // Esc fecha; a página de trás não rola enquanto o pop-up está aberto.
  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      if (grupoAberto) setGrupoAberto(false);
      else fechar();
    };
    window.addEventListener("keydown", aoTeclar);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    botaoFecharRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = overflow;
    };
  }, [aberto, fechar, grupoAberto]);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (enviando) return;
    const p = validarLeadEbook(dados);
    if (p) return setErro(p);
    if (SITE_KEY_TURNSTILE && !tokenTurnstileRef.current) {
      return setErro("Aguarde um instante: estamos confirmando que você não é um robô. Tente de novo em alguns segundos.");
    }
    setErro("");
    setEnviando(true);
    try {
      const r = await pedirEbookGuia(dados, tokenTurnstileRef.current, origem);
      // O token vale uma única vez: pede outro para uma nova tentativa (sem deixar uma falha aqui esconder a resposta).
      tokenTurnstileRef.current = null;
      try {
        if (widgetIdRef.current) turnstileApi()?.reset(widgetIdRef.current);
      } catch {
        /* sem widget para reiniciar */
      }
      if (r.error || !r.url) {
        setErro(r.error ?? "Não foi possível liberar o e-book agora.");
        return;
      }
      setResultado(r);
      setGrupoAberto(Boolean(r.grupoUrl || r.grupoIndisponivel));
      window.location.href = r.url; // começa o download sem sair da página
    } catch (err) {
      console.error("[ebook-lead] Falha no envio:", err);
      setErro("O envio falhou. Confira a sua conexão e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  async function enviarExtras() {
    if (!resultado?.chave || extrasEnviando) return;
    setExtrasErro("");
    setExtrasEnviando(true);
    try {
      const r = await complementarLeadEbook(resultado.chave, extras);
      if (r.error || !r.ok) setExtrasErro(r.error ?? "Não foi possível guardar agora.");
      else setExtrasOk(true);
    } catch {
      setExtrasErro("O envio falhou. Confira a sua conexão e tente de novo.");
    } finally {
      setExtrasEnviando(false);
    }
  }

  if (!aberto) return null;

  const set = (k: "nome" | "email" | "whatsapp") => (ev: React.ChangeEvent<HTMLInputElement>) => {
    setDados({ ...dados, [k]: ev.target.value });
    setErro("");
  };
  const mudarExtra = (k: keyof RespostasExtrasLead) => (v: string) => setExtras((e) => ({ ...e, [k]: v }));
  const perfilEscolhido = dados.perfil;
  const ehLeitor = perfilEscolhido === "leitor";

  return (
    <div
      onClick={(ev) => ev.target === ev.currentTarget && fechar()}
      style={{ position: "fixed", inset: 0, background: "rgba(0,20,60,0.62)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", overflowY: "auto" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ebook-lead-titulo"
        style={{ background: "white", borderRadius: "12px", width: "100%", maxWidth: "800px", display: "flex", overflow: "hidden", position: "relative", boxShadow: "0 20px 60px rgba(0,0,0,0.35)", margin: "auto" }}
      >
        <button
          ref={botaoFecharRef}
          type="button"
          onClick={fechar}
          aria-label="Fechar"
          style={{ position: "absolute", top: "10px", right: "12px", background: "white", border: "1px solid #E0E0E0", borderRadius: "50%", width: "32px", height: "32px", fontSize: "18px", lineHeight: 1, cursor: "pointer", color: "#444", zIndex: 1 }}
        >
          ×
        </button>

        <div className="ebook-lead-capa" style={{ background: "#002776", padding: "28px 24px", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "18px", flex: "0 0 270px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- capa do e-book, imagem fixa e já otimizada */}
          <img src="/ebook-capa.jpg" alt={`Capa do e-book ${EBOOK_GUIA.titulo}`} width={320} height={451} style={{ width: "100%", height: "auto", borderRadius: "4px", boxShadow: "0 8px 24px rgba(0,0,0,0.4)" }} />
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="ebook-lead-ig" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "white", fontSize: "14px", fontWeight: 600, textDecoration: "none" }}>
            <InstagramGlifo tamanho={22} />
            Siga-nos no Instagram
          </a>
        </div>

        <div style={{ flex: 1, padding: "26px 28px 22px", minWidth: 0 }}>
          {resultado ? (
            <div role="status" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "1.5px", color: "#009B3A", textTransform: "uppercase", marginBottom: "4px" }}>Tudo certo</div>
                <h2 id="ebook-lead-titulo" style={{ fontSize: "22px", fontWeight: 700, color: "#002776", margin: 0, lineHeight: 1.2, paddingRight: "28px" }}>O seu e-book está a caminho</h2>
                <p style={{ fontSize: "13px", lineHeight: 1.55, color: "#444", margin: "8px 0 0" }}>
                  O download começou. Se não começar, use o botão abaixo (o link vale por algumas horas).
                </p>
                <a href={resultado.url} style={{ display: "inline-block", marginTop: "10px", background: "#009B3A", color: "white", padding: "11px 20px", borderRadius: "6px", fontSize: "14px", fontWeight: 700, textDecoration: "none" }}>
                  Baixar o e-book
                </a>
              </div>

              {resultado.grupoUrl && (
                <div style={{ background: "#F2F7F3", border: "1px solid #CFE5D6", borderRadius: "10px", padding: "14px 16px" }}>
                  <div style={{ fontSize: "15px", fontWeight: 700, color: "#007A2E" }}>👥 Entre no grupo do Coletivo</div>
                  <p style={{ fontSize: "13px", lineHeight: 1.5, color: "#444", margin: "6px 0 10px" }}>
                    Converse com autores, ilustradores e profissionais do livro, troque experiências e divulgue o seu trabalho.
                  </p>
                  <a href={resultado.grupoUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", background: "#25D366", color: "#073B1C", padding: "11px 20px", borderRadius: "6px", fontSize: "14px", fontWeight: 700, textDecoration: "none" }}>
                    Entrar no grupo do WhatsApp
                  </a>
                </div>
              )}
              {resultado.grupoIndisponivel && (
                <div style={{ background: "#FEF6E7", borderRadius: "10px", padding: "12px 14px", fontSize: "13px", lineHeight: 1.5, color: "#7A5A12" }}>
                  O convite para o grupo do Coletivo está sendo preparado. Siga o nosso Instagram para receber o link assim que ele estiver pronto.
                </div>
              )}
              {!resultado.grupoUrl && !resultado.grupoIndisponivel && (
                <div style={{ background: "#F2F4F8", borderRadius: "10px", padding: "12px 14px", fontSize: "13px", lineHeight: 1.5, color: "#444" }}>
                  Acompanhe o Coletivo no Instagram para ver lançamentos, eventos e oportunidades para quem ama livros.
                </div>
              )}

              {/* Segunda tela: opcional. */}
              {resultado.chave && !extrasOk && (
                <div style={{ borderTop: "1px solid #EEE", paddingTop: "12px" }}>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "#002776" }}>Quer nos contar mais sobre você?</div>
                  <p style={{ fontSize: "12px", color: "#777", margin: "2px 0 10px" }}>Opcional, leva um minuto e ajuda o coletivo a ajudar você.</p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px" }}>
                    {dados.perfil === "autor_publicado" && (
                      <>
                        <Pergunta id="ex-livros" texto="Quantos livros você já publicou?" valor={extras.livros ?? ""} opcoes={OPCOES_LIVROS_PUBLICADOS} onChange={mudarExtra("livros")} />
                        <Pergunta id="ex-forma" texto="Como você publicou?" valor={extras.formaPublicacao ?? ""} opcoes={OPCOES_FORMA_PUBLICACAO} onChange={mudarExtra("formaPublicacao")} />
                        <Pergunta id="ex-genero" texto="Qual é o seu gênero principal?" valor={extras.genero ?? ""} opcoes={GENEROS} onChange={mudarExtra("genero")} />
                      </>
                    )}
                    {dados.perfil === "autor_iniciante" && (
                      <>
                        <Pergunta id="ex-etapa" texto="Em que etapa está o seu livro?" valor={extras.etapa ?? ""} opcoes={OPCOES_ETAPA} onChange={mudarExtra("etapa")} />
                        <Pergunta id="ex-dificuldade" texto="Qual é a sua maior dificuldade?" valor={extras.dificuldade ?? ""} opcoes={OPCOES_DIFICULDADE} onChange={mudarExtra("dificuldade")} />
                      </>
                    )}
                    {(dados.perfil === "ilustrador" || dados.perfil === "revisor_editor" || dados.perfil === "mercado") && (
                      <div>
                        <label htmlFor="ex-servico" style={rotulo}>Qual serviço você oferece?</label>
                        <input id="ex-servico" type="text" maxLength={80} value={extras.servico ?? ""} onChange={(ev) => mudarExtra("servico")(ev.target.value)} placeholder="Ex.: capas, revisão, diagramação" style={campo} />
                      </div>
                    )}
                    <Pergunta id="ex-uf" texto="Em que estado você mora?" valor={extras.uf ?? ""} opcoes={UFS} onChange={mudarExtra("uf")} />
                    {!ehLeitor && (
                      <div>
                        <label htmlFor="ex-insta" style={rotulo}>Seu Instagram</label>
                        <input id="ex-insta" type="text" maxLength={60} value={extras.instagram ?? ""} onChange={(ev) => mudarExtra("instagram")(ev.target.value)} placeholder="@seuusuario" style={campo} />
                      </div>
                    )}
                    <Pergunta id="ex-como" texto="Como conheceu o Coletivo?" valor={extras.comoConheceu ?? ""} opcoes={OPCOES_COMO_CONHECEU} onChange={mudarExtra("comoConheceu")} />
                  </div>
                  {extrasErro && <div role="alert" style={{ background: "#FDECEA", color: "#B71C1C", padding: "8px 10px", borderRadius: "6px", fontSize: "12px", marginTop: "10px" }}>{extrasErro}</div>}
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", marginTop: "12px", flexWrap: "wrap" }}>
                    <button type="button" onClick={enviarExtras} disabled={extrasEnviando} style={{ background: extrasEnviando ? "#8a98b8" : "#002776", color: "white", border: "none", padding: "10px 18px", borderRadius: "6px", fontSize: "14px", fontWeight: 700, cursor: extrasEnviando ? "wait" : "pointer" }}>
                      {extrasEnviando ? "Enviando..." : "Enviar respostas"}
                    </button>
                    <button type="button" onClick={fechar} style={{ background: "none", border: "none", color: "#666", fontSize: "13px", cursor: "pointer", textDecoration: "underline", padding: 0 }}>
                      Agora não
                    </button>
                  </div>
                </div>
              )}
              {extrasOk && (
                <div style={{ borderTop: "1px solid #EEE", paddingTop: "12px", fontSize: "14px", color: "#007A2E", fontWeight: 600 }}>
                  ✓ Obrigado! Suas respostas foram enviadas.
                  <div style={{ marginTop: "8px" }}>
                    <button type="button" onClick={fechar} style={{ background: "none", border: "none", color: "#666", fontSize: "13px", cursor: "pointer", textDecoration: "underline", padding: 0, fontWeight: 400 }}>
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form className="ebook-lead-form" onSubmit={enviar} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "1.5px", color: "#009B3A", textTransform: "uppercase" }}>E-book gratuito</div>
              <h2 id="ebook-lead-titulo" style={{ fontSize: "22px", fontWeight: 700, color: "#002776", margin: 0, lineHeight: 1.2, paddingRight: "28px" }}>
                Participe do Coletivo que valoriza o autor independente
              </h2>
              <p style={{ fontSize: "13px", lineHeight: 1.5, color: "#262626", margin: "0 0 2px" }}>
                Do texto ao livro pronto, da impressão à divulgação, e como o Coletivo Autores do Brasil pode ajudar na sua jornada. Preencha, baixe agora e participe do coletivo que te valoriza.
              </p>
              <div>
                <label htmlFor="eb-nome" style={rotulo}>Nome</label>
                <input id="eb-nome" type="text" autoComplete="name" required maxLength={150} value={dados.nome} onChange={set("nome")} style={campo} />
              </div>
              <div>
                <label htmlFor="eb-email" style={rotulo}>E-mail</label>
                <input id="eb-email" type="email" autoComplete="email" required maxLength={200} value={dados.email} onChange={set("email")} style={campo} />
              </div>
              <div>
                <label htmlFor="eb-whats" style={rotulo}>WhatsApp com DDD</label>
                <input id="eb-whats" type="tel" autoComplete="tel" inputMode="tel" required maxLength={30} value={dados.whatsapp} onChange={set("whatsapp")} placeholder="(00) 00000-0000" style={campo} />
              </div>

              <fieldset style={{ border: "none", padding: 0, margin: "2px 0 0" }}>
                <legend style={rotulo}>Qual é o seu perfil?</legend>
                <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                  {PERFIS_LEAD.map((p) => (
                    <div key={p.id}>
                      <label style={{ display: "flex", gap: "9px", alignItems: "center", fontSize: "13px", cursor: "pointer", padding: "7px 10px", borderRadius: "6px", border: `1px solid ${dados.perfil === p.id ? "#009B3A" : "#E0E0E0"}`, background: dados.perfil === p.id ? "#F2F7F3" : "white" }}>
                        <input type="radio" name="ebook-perfil" value={p.id} checked={dados.perfil === p.id} onChange={() => { setDados({ ...dados, perfil: p.id, detalhe: "" }); setErro(""); }} style={{ flexShrink: 0 }} />
                        {p.rotulo}
                      </label>
                      {dados.perfil === p.id && (p.id === "autor_publicado" || p.id === "outro") && (
                        <div style={{ margin: "6px 0 2px 4px", padding: "10px 12px", background: "#F7F9FC", border: "1px solid #DDE5F2", borderRadius: "6px" }}>
                          <label htmlFor="eb-detalhe" style={rotulo}>
                            {p.id === "autor_publicado" ? "Qual(is) o(s) nome(s) do(s) seu(s) livro(s)?" : "Qual é a sua área de atuação?"}
                          </label>
                          <input
                            id="eb-detalhe"
                            type="text"
                            required
                            maxLength={300}
                            autoFocus
                            value={dados.detalhe}
                            onChange={(ev) => { setDados({ ...dados, detalhe: ev.target.value }); setErro(""); }}
                            placeholder={p.id === "autor_publicado" ? "Ex.: O Cortiço; Mares do Sul (separe por vírgula)" : "Ex.: tradutor, bibliotecário, professor, designer"}
                            style={campo}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>

              <label style={{ display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "12px", lineHeight: 1.45, color: "#444", cursor: "pointer" }}>
                <input type="checkbox" checked={dados.aceite} onChange={(ev) => { setDados({ ...dados, aceite: ev.target.checked }); setErro(""); }} style={{ marginTop: "2px", flexShrink: 0 }} />
                <span>
                  Autorizo o envio do e-book e o contato do Coletivo Autores do Brasil por e-mail e WhatsApp, conforme a{" "}
                  <Link prefetch={false} href="/politica-de-privacidade" target="_blank" style={{ color: "#002776", textDecoration: "underline" }}>Política de Privacidade</Link>.
                </span>
              </label>
              {SITE_KEY_TURNSTILE && (
                <>
                  <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
                  <div ref={caixaTurnstileRef} />
                </>
              )}
              {erro && <div role="alert" style={{ background: "#FDECEA", color: "#B71C1C", padding: "10px 12px", borderRadius: "6px", fontSize: "13px" }}>{erro}</div>}
              <button
                type="submit"
                disabled={enviando}
                style={{ background: enviando ? "#8a98b8" : "#009B3A", color: "white", border: "none", padding: "13px 20px", borderRadius: "6px", fontSize: "15px", fontWeight: 700, cursor: enviando ? "wait" : "pointer" }}
              >
                {enviando ? "Liberando..." : perfilEscolhido && !ehLeitor ? "Baixar e-book e participar do grupo dos Autores Independentes do Brasil" : "Baixar e-book"}
              </button>
              {/* No celular a coluna da capa some; o convite do Instagram aparece aqui, embaixo do botão. */}
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="ebook-lead-ig-celular" style={{ alignItems: "center", justifyContent: "center", gap: "8px", color: "#002776", fontSize: "13px", fontWeight: 600, textDecoration: "none" }}>
                <InstagramGlifo tamanho={18} />
                Siga-nos no Instagram
              </a>
            </form>
          )}
        </div>
      </div>
      {/* Segundo pop-up: convite para o grupo, por cima do primeiro, logo depois de começar o download. */}
      {grupoAberto && resultado && (
        <div
          onClick={(ev) => { ev.stopPropagation(); if (ev.target === ev.currentTarget) setGrupoAberto(false); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,20,60,0.55)", zIndex: 1001, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", overflowY: "auto" }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="ebook-grupo-titulo" style={{ background: "white", borderRadius: "12px", width: "100%", maxWidth: "440px", padding: "28px 26px 22px", position: "relative", boxShadow: "0 20px 60px rgba(0,0,0,0.4)", margin: "auto", textAlign: "center" }}>
            <button type="button" onClick={() => setGrupoAberto(false)} aria-label="Fechar" style={{ position: "absolute", top: "10px", right: "12px", background: "white", border: "1px solid #E0E0E0", borderRadius: "50%", width: "32px", height: "32px", fontSize: "18px", lineHeight: 1, cursor: "pointer", color: "#444" }}>
              ×
            </button>
            <div style={{ fontSize: "34px", lineHeight: 1 }}>👥</div>
            <h2 id="ebook-grupo-titulo" style={{ fontSize: "20px", fontWeight: 700, color: "#002776", margin: "10px 0 6px" }}>Seu e-book já está baixando!</h2>
            {resultado.grupoUrl ? (
              <>
                <p style={{ fontSize: "14px", lineHeight: 1.55, color: "#444", margin: "0 0 14px" }}>
                  Agora entre no grupo dos <strong>Autores Independentes do Brasil</strong> no WhatsApp: converse com autores e profissionais do livro, troque experiências e divulgue o seu trabalho.
                </p>
                <a href={resultado.grupoUrl} target="_blank" rel="noopener noreferrer" style={{ display: "block", background: "#25D366", color: "#073B1C", padding: "13px 20px", borderRadius: "6px", fontSize: "15px", fontWeight: 700, textDecoration: "none" }}>
                  Entrar no grupo do WhatsApp
                </a>
                <p style={{ fontSize: "11px", lineHeight: 1.45, color: "#777", margin: "10px 0 0" }}>Quem está no grupo vê o número dos outros participantes.</p>
              </>
            ) : (
              <p style={{ fontSize: "14px", lineHeight: 1.55, color: "#7A5A12", background: "#FEF6E7", borderRadius: "8px", padding: "12px 14px", margin: 0 }}>
                O convite para o grupo está sendo preparado. Siga o nosso Instagram para receber o link assim que ele estiver pronto.
              </p>
            )}
            <button type="button" onClick={() => setGrupoAberto(false)} style={{ marginTop: "12px", background: "none", border: "none", color: "#666", fontSize: "13px", cursor: "pointer", textDecoration: "underline" }}>
              Continuar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

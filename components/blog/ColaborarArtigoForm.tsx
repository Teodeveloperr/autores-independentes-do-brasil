"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import TurnstileWidget from "@/components/TurnstileWidget";
import { enviarArtigoColaborador } from "@/app/blog/colaborar/actions";
import { FRASE_COLABORADOR, validarArtigoColaborador } from "@/lib/blogColaborador";
import { CATEGORIAS_BLOG } from "@/lib/adminOptions";
import { BYTES_PARA_RECONHECER, EXTENSAO_POR_TIPO, MENSAGEM_HEIC, MENSAGEM_NAO_IMAGEM, detectarTipoImagem, ehHeicOuAvif } from "@/lib/imagemTipo";
import { MENSAGEM_VERIFICACAO_INDISPONIVEL, erroDoTurnstile, reiniciarTurnstile, tokenTurnstile } from "@/lib/turnstileCliente";

const campo: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "14px", background: "white" };
const rotulo: React.CSSProperties = { display: "block", fontSize: "14px", fontWeight: 600, marginBottom: "6px" };
const TEM_ANTI_ROBO = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
const TIPOS_CAPA = ["image/png", "image/jpeg", "image/webp"];

// Mesmos botões do editor do painel admin (negrito, itálico, sublinhado e imagem).
const botaoBarra: React.CSSProperties = { background: "#F6F6F6", border: "1px solid #DDD", borderRadius: "4px", width: "30px", height: "30px", fontSize: "13px", color: "#262626", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };

/** Envia uma imagem do formulário (capa ou imagem do texto) para a pasta do convite e devolve o endereço. */
async function enviarImagem(arquivo: File, token: string): Promise<string> {
  const inicio = new Uint8Array(await arquivo.slice(0, BYTES_PARA_RECONHECER).arrayBuffer());
  const tipo = detectarTipoImagem(inicio);
  if (!tipo || !TIPOS_CAPA.includes(tipo)) throw new Error(tipo ? "Use uma imagem PNG, JPG ou WebP." : ehHeicOuAvif(inicio) ? MENSAGEM_HEIC : MENSAGEM_NAO_IMAGEM);
  if (arquivo.size > 3 * 1024 * 1024) throw new Error("A imagem deve ter até 3 MB.");
  const nomeSeguro = arquivo.name.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9._-]/g, "-") + EXTENSAO_POR_TIPO[tipo];
  const blob = await upload(`blog-colaboradores/${Date.now()}-${nomeSeguro}`, arquivo, {
    access: "public",
    handleUploadUrl: "/api/blog/colaborador-upload",
    clientPayload: JSON.stringify({ token }),
    contentType: tipo,
  });
  return blob.url;
}

export default function ColaborarArtigoForm({ token, nomeSugerido }: { token: string; nomeSugerido: string }) {
  const [dados, setDados] = useState({ nome: nomeSugerido, email: "", titulo: "", resumo: "", conteudo: "", categoria: CATEGORIAS_BLOG[0] as string });
  const [capa, setCapa] = useState<File | null>(null);
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [enviandoImagemTexto, setEnviandoImagemTexto] = useState(false);
  const conteudoRef = useRef<HTMLTextAreaElement>(null);

  // Envolve o trecho selecionado (ou insere no cursor) e devolve o cursor para o lugar certo depois da atualização.
  function editarTexto(antes: string, depois: string = antes) {
    const el = conteudoRef.current;
    if (!el) return;
    const { selectionStart, selectionEnd, value } = el;
    const selecionado = value.slice(selectionStart, selectionEnd);
    const novo = value.slice(0, selectionStart) + antes + selecionado + depois + value.slice(selectionEnd);
    const cursor = selectionStart + antes.length + selecionado.length + depois.length;
    setDados((d) => ({ ...d, conteudo: novo }));
    setErro("");
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true });
      el.setSelectionRange(cursor, cursor);
    });
  }

  async function inserirImagemNoTexto(ev: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = ev.target.files?.[0];
    ev.target.value = "";
    if (!arquivo) return;
    setEnviandoImagemTexto(true);
    try {
      const url = await enviarImagem(arquivo, token);
      editarTexto(`\n![](${url})\n`, "");
    } catch (err) {
      setErro(err instanceof Error && err.message ? err.message : "Não foi possível enviar a imagem. Tente novamente.");
    } finally {
      setEnviandoImagemTexto(false);
    }
  }

  const set = (k: keyof typeof dados) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setDados({ ...dados, [k]: ev.target.value });
    setErro("");
  };

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (enviando) return;
    const p = validarArtigoColaborador({ ...dados, capaUrl: "" }, CATEGORIAS_BLOG);
    if (p) return setErro(p);
    if (!aceite) return setErro("Marque a caixa para confirmar que o texto é seu e autorizar a publicação.");
    try {
      const turnstile = tokenTurnstile();
      if (TEM_ANTI_ROBO && !turnstile) return setErro(MENSAGEM_VERIFICACAO_INDISPONIVEL);
      setErro("");

      let capaUrl = "";
      if (capa) {
        setEnviando("Enviando a capa...");
        capaUrl = await enviarImagem(capa, token);
      }

      setEnviando("Enviando o artigo...");
      const r = await enviarArtigoColaborador(token, { ...dados, capaUrl }, turnstile);
      reiniciarTurnstile();
      if (r.error || !r.ok) return setErro(r.error ?? "Não foi possível enviar o artigo.");
      setEnviado(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("[blog-colaborador] Falha no envio:", err);
      setErro(erroDoTurnstile(err) ? MENSAGEM_VERIFICACAO_INDISPONIVEL : err instanceof Error && err.message ? err.message : "O envio falhou. Confira a sua conexão e tente de novo.");
    } finally {
      setEnviando("");
    }
  }

  if (enviado) {
    return (
      <div role="status" style={{ background: "#E8F5E9", color: "#1B5E20", padding: "24px", borderRadius: "8px", fontSize: "15px", lineHeight: 1.6 }}>
        <b style={{ fontSize: "18px" }}>Artigo enviado!</b>
        <p style={{ margin: "8px 0 0" }}>
          Recebemos o seu texto. O Coletivo vai ler e, estando tudo certo, publicar no blog com o seu nome. Se precisarmos de algum ajuste, entramos em contato pelo e-mail {dados.email}.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
        <div>
          <label htmlFor="ca-nome" style={rotulo}>Seu nome (como aparece no artigo) *</label>
          <input id="ca-nome" type="text" autoComplete="name" required maxLength={120} value={dados.nome} onChange={set("nome")} style={campo} />
        </div>
        <div>
          <label htmlFor="ca-email" style={rotulo}>Seu e-mail de contato *</label>
          <input id="ca-email" type="email" autoComplete="email" required maxLength={200} value={dados.email} onChange={set("email")} style={campo} />
          <p style={{ fontSize: "12px", color: "#777", margin: "4px 0 0" }}>Não aparece no site: só o Coletivo vê.</p>
        </div>
      </div>
      <div>
        <label htmlFor="ca-titulo" style={rotulo}>Título do artigo *</label>
        <input id="ca-titulo" type="text" required maxLength={200} value={dados.titulo} onChange={set("titulo")} style={campo} />
      </div>
      <div>
        <label htmlFor="ca-categoria" style={rotulo}>Categoria *</label>
        <select id="ca-categoria" value={dados.categoria} onChange={set("categoria")} style={campo}>
          {CATEGORIAS_BLOG.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="ca-resumo" style={rotulo}>Resumo * <span style={{ fontWeight: 400, color: "#666" }}>(aparece no cartão do artigo, até 500 caracteres)</span></label>
        <textarea id="ca-resumo" required maxLength={500} value={dados.resumo} onChange={set("resumo")} style={{ ...campo, minHeight: "80px", resize: "vertical" }} />
      </div>
      <div>
        <label htmlFor="ca-conteudo" style={rotulo}>Texto do artigo *</label>
        <div style={{ display: "flex", gap: "6px", marginBottom: "6px" }}>
          <button type="button" title="Negrito" style={botaoBarra} onClick={() => editarTexto("**")}>
            <strong>B</strong>
          </button>
          <button type="button" title="Itálico" style={botaoBarra} onClick={() => editarTexto("*")}>
            <em>I</em>
          </button>
          <button type="button" title="Sublinhado" style={botaoBarra} onClick={() => editarTexto("__")}>
            <u>S</u>
          </button>
          <label htmlFor="ca-imagem-texto" title="Inserir imagem" style={{ ...botaoBarra, opacity: enviandoImagemTexto ? 0.6 : 1 }}>
            {enviandoImagemTexto ? "…" : "🖼️"}
          </label>
          <input id="ca-imagem-texto" type="file" accept="image/png,image/jpeg,image/webp" disabled={enviandoImagemTexto} onChange={inserirImagemNoTexto} style={{ display: "none" }} />
        </div>
        <textarea ref={conteudoRef} id="ca-conteudo" required maxLength={30000} value={dados.conteudo} onChange={set("conteudo")} style={{ ...campo, minHeight: "280px", resize: "vertical", lineHeight: 1.6 }} />
        <p style={{ fontSize: "12px", color: "#777", margin: "4px 0 0" }}>
          Selecione um trecho de texto e clique em B, I ou S para formatar. O botão 🖼️ insere uma imagem na posição do cursor (PNG, JPG ou WebP, até 3 MB). Separe os parágrafos com uma linha em branco.
        </p>
      </div>
      <div>
        <label htmlFor="ca-capa" style={rotulo}>Imagem de capa <span style={{ fontWeight: 400, color: "#666" }}>(opcional, PNG, JPG ou WebP, até 3 MB)</span></label>
        <input id="ca-capa" type="file" accept="image/png,image/jpeg,image/webp" onChange={(ev) => { setCapa(ev.target.files?.[0] ?? null); setErro(""); }} style={{ ...campo, padding: "8px" }} />
      </div>
      <label style={{ display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "13px", lineHeight: 1.5, color: "#444", cursor: "pointer" }}>
        <input type="checkbox" checked={aceite} onChange={(ev) => { setAceite(ev.target.checked); setErro(""); }} style={{ marginTop: "3px", flexShrink: 0 }} />
        <span>Declaro que o texto é de minha autoria, autorizo a sua publicação no blog do Coletivo e sei que ele só será publicado depois da aprovação. {FRASE_COLABORADOR}</span>
      </label>
      <TurnstileWidget />
      {erro && <div role="alert" style={{ background: "#FDECEA", color: "#B71C1C", padding: "12px 14px", borderRadius: "6px", fontSize: "14px" }}>{erro}</div>}
      <button type="submit" disabled={!!enviando} style={{ background: enviando ? "#8a98b8" : "#002776", color: "white", border: "none", padding: "14px 24px", borderRadius: "6px", fontSize: "15px", fontWeight: 700, cursor: enviando ? "wait" : "pointer" }}>
        {enviando || "Enviar artigo para aprovação"}
      </button>
    </form>
  );
}

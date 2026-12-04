"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useImageUpload } from "@/hooks/useImageUpload";
import { uploadImage } from "@/lib/upload-client";
import { addArticle, updateArticle, removeArticle, aprovarArtigo, criarConviteArtigo, revogarConviteArtigo } from "@/app/admin/actions";
import { copiarTexto } from "@/lib/copiarTexto";
import { CONVITE_ARTIGO_DIAS_MAX, CONVITE_ARTIGO_DIAS_PADRAO, CONVITE_ARTIGO_USOS_MAX, linkConviteArtigo } from "@/lib/blogColaborador";
import { CATEGORIAS_BLOG as CATEGORIAS } from "@/lib/adminOptions";
import type { Article, ConviteArtigoRow } from "./types";

function wrapSelection(textarea: HTMLTextAreaElement, before: string, after: string = before) {
  const { selectionStart, selectionEnd, value, scrollTop } = textarea;
  const selected = value.slice(selectionStart, selectionEnd);
  textarea.value = value.slice(0, selectionStart) + before + selected + after + value.slice(selectionEnd);
  const cursorPos = selectionStart + before.length + selected.length + after.length;
  // focus({ preventScroll: true }) evita que o navegador role a página pra "reencontrar"
  // o campo ao devolver o foco pra ele depois do clique no botão da barra de ferramentas.
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(cursorPos, cursorPos);
  textarea.scrollTop = scrollTop;
}

function insertAtCursor(textarea: HTMLTextAreaElement, text: string) {
  const { selectionStart, selectionEnd, value, scrollTop } = textarea;
  textarea.value = value.slice(0, selectionStart) + text + value.slice(selectionEnd);
  const cursorPos = selectionStart + text.length;
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(cursorPos, cursorPos);
  textarea.scrollTop = scrollTop;
}

const toolbarBtnStyle: React.CSSProperties = {
  background: "#F6F6F6",
  border: "1px solid #DDD",
  borderRadius: "4px",
  width: "30px",
  height: "30px",
  fontSize: "13px",
  color: "#262626",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
};

export default function AdminBlogView({ artigos: todos, convites }: { artigos: Article[]; convites: ConviteArtigoRow[] }) {
  // Os de colaboradores esperam aprovação ("pendente"); só os publicados aparecem no blog e na lista de baixo.
  const pendentes = todos.filter((a) => a.status === "pendente");
  const artigos = todos.filter((a) => a.status !== "pendente");
  const capa = useImageUpload("blog-capas");
  const [pending, startTransition] = useTransition();
  const [enviandoImagemConteudo, setEnviandoImagemConteudo] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const conteudoRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  const editing = todos.find((a) => a.id === editingId) ?? null;
  const [lendoId, setLendoId] = useState<string | null>(null);
  // Momento em que a tela abriu (para marcar convites vencidos sem chamar Date.now durante a renderização).
  const [agora] = useState(() => Date.now());
  const [conviteNome, setConviteNome] = useState("");
  const [conviteDias, setConviteDias] = useState(CONVITE_ARTIGO_DIAS_PADRAO);
  const [conviteUsos, setConviteUsos] = useState(1);
  const [conviteErro, setConviteErro] = useState("");
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [novoLink, setNovoLink] = useState("");

  async function copiarLink(id: string, link: string) {
    if (await copiarTexto(link)) {
      setCopiadoId(id);
      setTimeout(() => setCopiadoId(null), 2200);
    }
  }

  function gerarConvite() {
    setConviteErro("");
    startTransition(async () => {
      const r = await criarConviteArtigo(conviteNome, conviteDias, conviteUsos);
      if (r.error || !r.token) {
        setConviteErro(r.error ?? "Não foi possível criar o convite.");
        return;
      }
      const link = linkConviteArtigo(r.token, window.location.origin);
      setNovoLink(link);
      setConviteNome("");
      await copiarLink("novo", link);
      router.refresh();
    });
  }

  function aprovar(id: string) {
    startTransition(async () => {
      const r = await aprovarArtigo(id);
      if (r.error) window.alert(r.error);
      router.refresh();
    });
  }

  function recusar(id: string) {
    if (!window.confirm("Recusar e apagar este artigo de colaborador? Isso não pode ser desfeito.")) return;
    if (editingId === id) setEditingId(null);
    startTransition(async () => {
      await removeArticle(id);
      router.refresh();
    });
  }

  function revogar(id: string) {
    if (!window.confirm("Cancelar este convite? O link deixa de funcionar na hora.")) return;
    startTransition(async () => {
      await revogarConviteArtigo(id);
      router.refresh();
    });
  }

  useEffect(() => {
    capa.setUrl(editing?.capaUrl ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  async function onInsertImagemConteudo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !conteudoRef.current) return;
    if (file.size > 5 * 1024 * 1024) {
      window.alert("A imagem deve ter até 5MB.");
      return;
    }
    setEnviandoImagemConteudo(true);
    try {
      const url = await uploadImage(file, "blog-conteudo");
      insertAtCursor(conteudoRef.current, `\n![](${url})\n`);
    } catch {
      window.alert("Não foi possível enviar a imagem. Tente novamente.");
    } finally {
      setEnviandoImagemConteudo(false);
    }
  }

  function onRemove(id: string) {
    const ok = window.confirm("Remover este artigo do blog?");
    if (!ok) return;
    if (editingId === id) setEditingId(null);
    startTransition(async () => {
      await removeArticle(id);
      router.refresh();
    });
  }

  return (
    <div>
      <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "20px" }}>Blog do Coletivo</h2>
      <p style={{ fontSize: "13px", color: "#666", marginBottom: "20px" }}>
        Estes artigos aparecem na página pública &quot;Blog&quot; para todos os visitantes.
      </p>

      {pendentes.length > 0 && (
        <div style={{ background: "#FFF8E1", border: "1px solid #F0D98A", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#7A5A12", margin: "0 0 4px" }}>⏳ Artigos de colaboradores aguardando aprovação ({pendentes.length})</h3>
          <p style={{ fontSize: "12px", color: "#7A5A12", margin: "0 0 14px" }}>Ainda não estão no blog. Leia, ajuste se precisar (✏️ abre o formulário abaixo) e aprove ou recuse.</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {pendentes.map((a) => (
              <div key={a.id} style={{ background: "white", borderRadius: "8px", padding: "14px" }}>
                <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: "200px" }}>
                    <div style={{ fontWeight: 700, fontSize: "14px" }}>{a.titulo}</div>
                    <div style={{ fontSize: "12px", color: "#666" }}>{a.categoria} • {a.autorNome}{a.colaboradorEmail ? ` • ${a.colaboradorEmail}` : ""}</div>
                  </div>
                  <button type="button" onClick={() => setLendoId(lendoId === a.id ? null : a.id)} style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", padding: "8px 12px", fontSize: "13px" }}>
                    {lendoId === a.id ? "Fechar texto" : "Ler texto"}
                  </button>
                  <button type="button" title="Editar antes de aprovar" onClick={() => { setEditingId(a.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", width: "36px", height: "36px", fontSize: "13px" }}>✏️</button>
                  <button type="button" onClick={() => aprovar(a.id)} disabled={pending} style={{ background: "#009B3A", color: "white", border: "none", borderRadius: "6px", padding: "9px 14px", fontSize: "13px", fontWeight: 700 }}>Aprovar e publicar</button>
                  <button type="button" onClick={() => recusar(a.id)} disabled={pending} style={{ background: "white", border: "1px solid #DDD", color: "#C0392B", borderRadius: "6px", padding: "9px 14px", fontSize: "13px", fontWeight: 600 }}>Recusar</button>
                </div>
                {lendoId === a.id && (
                  <div style={{ marginTop: "12px", borderTop: "1px solid #EEE", paddingTop: "12px" }}>
                    {a.capaUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- prévia da capa enviada pelo colaborador
                      <img src={a.capaUrl} alt="" style={{ maxWidth: "260px", height: "auto", borderRadius: "6px", marginBottom: "10px", display: "block" }} />
                    )}
                    <p style={{ fontSize: "13px", color: "#444", fontStyle: "italic", margin: "0 0 10px" }}>{a.resumo}</p>
                    <div style={{ fontSize: "13px", color: "#262626", lineHeight: 1.7, whiteSpace: "pre-wrap", maxHeight: "320px", overflowY: "auto" }}>{a.conteudo}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ background: "white", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
        <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#002776", margin: "0 0 4px" }}>✉️ Convidar alguém para escrever no blog</h3>
        <p style={{ fontSize: "12px", color: "#666", margin: "0 0 14px" }}>
          Gere um link e envie por WhatsApp ou e-mail. A pessoa não precisa de conta: preenche o artigo e ele cai aqui, aguardando a sua aprovação. O link vence no prazo ou quando o número de artigos acabar.
        </p>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 200px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>Para quem é (opcional)</label>
            <input type="text" value={conviteNome} onChange={(ev) => setConviteNome(ev.target.value)} maxLength={120} placeholder="Ex: Mariana Costa" style={{ width: "100%", boxSizing: "border-box", padding: "9px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
          </div>
          <div style={{ width: "120px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>Vale por (dias)</label>
            <input type="number" min={1} max={CONVITE_ARTIGO_DIAS_MAX} value={conviteDias} onChange={(ev) => setConviteDias(Number(ev.target.value))} style={{ width: "100%", boxSizing: "border-box", padding: "9px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
          </div>
          <div style={{ width: "120px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>Nº de artigos</label>
            <input type="number" min={1} max={CONVITE_ARTIGO_USOS_MAX} value={conviteUsos} onChange={(ev) => setConviteUsos(Number(ev.target.value))} style={{ width: "100%", boxSizing: "border-box", padding: "9px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
          </div>
          <button type="button" onClick={gerarConvite} disabled={pending} style={{ background: "#002776", color: "white", border: "none", borderRadius: "6px", padding: "10px 16px", fontSize: "13px", fontWeight: 700, opacity: pending ? 0.7 : 1 }}>
            Gerar link
          </button>
        </div>
        {conviteErro && <p style={{ fontSize: "13px", color: "#C0392B", margin: "10px 0 0" }}>{conviteErro}</p>}
        {novoLink && (
          <div style={{ marginTop: "12px", background: "#F2F7F3", border: "1px solid #CFE5D6", borderRadius: "8px", padding: "10px 12px", fontSize: "13px" }}>
            <b style={{ color: "#007A2E" }}>{copiadoId === "novo" ? "✓ Link copiado! " : "Link gerado: "}</b>
            <span style={{ wordBreak: "break-all" }}>{novoLink}</span>
          </div>
        )}
        {convites.length > 0 && (
          <div style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
            {convites.map((c) => {
              const vencido = new Date(c.expiraEm).getTime() <= agora;
              const esgotado = c.usos >= c.usosMax;
              const ativo = !vencido && !esgotado;
              return (
                <div key={c.id} style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", fontSize: "13px", borderTop: "1px solid #EEE", paddingTop: "8px" }}>
                  <div style={{ flex: 1, minWidth: "180px" }}>
                    <b>{c.nome || "Sem nome"}</b>
                    <div style={{ fontSize: "12px", color: "#666" }}>
                      {c.usos}/{c.usosMax} artigo(s) enviado(s) • vence em {new Date(c.expiraEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                    </div>
                  </div>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: ativo ? "#009B3A" : "#999" }}>{ativo ? "Ativo" : vencido ? "Vencido" : "Usado"}</span>
                  {ativo && (
                    <button type="button" onClick={() => copiarLink(c.id, linkConviteArtigo(c.token, window.location.origin))} style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", padding: "6px 10px", fontSize: "12px" }}>
                      {copiadoId === c.id ? "✓ Copiado" : "Copiar link"}
                    </button>
                  )}
                  <button type="button" onClick={() => revogar(c.id)} disabled={pending} style={{ background: "white", border: "1px solid #DDD", color: "#C0392B", borderRadius: "6px", padding: "6px 10px", fontSize: "12px" }}>
                    {ativo ? "Cancelar" : "Apagar"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "20px", alignItems: "start" }}>
        <form
          key={editingId ?? "new"}
          action={(fd) => {
            fd.set("capaUrl", capa.url);
            setErro("");
            startTransition(async () => {
              const resultado = editingId ? await updateArticle(editingId, fd) : await addArticle(fd);
              if (resultado?.error) {
                setErro(resultado.error);
                return;
              }
              if (editingId) setEditingId(null);
              capa.setUrl("");
              router.refresh();
            });
          }}
          style={{ background: "white", borderRadius: "10px", padding: "24px", display: "flex", flexDirection: "column", gap: "14px" }}
        >
          <div style={{ fontWeight: 700, color: "#002776", marginBottom: "4px" }}>
            {editing ? "✏️ Editar artigo" : "📝 Novo artigo"}
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Título</label>
            <input name="titulo" type="text" required defaultValue={editing?.titulo} placeholder="Ex: O poder da literatura independente" style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Resumo</label>
            <textarea name="resumo" required defaultValue={editing?.resumo} placeholder="Breve descrição que aparece no card do artigo..." style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px", minHeight: "70px", resize: "vertical" }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Conteúdo do artigo</label>
            <div style={{ display: "flex", gap: "6px", marginBottom: "6px" }}>
              <button type="button" title="Negrito" style={toolbarBtnStyle} onClick={() => conteudoRef.current && wrapSelection(conteudoRef.current, "**")}>
                <strong>B</strong>
              </button>
              <button type="button" title="Itálico" style={toolbarBtnStyle} onClick={() => conteudoRef.current && wrapSelection(conteudoRef.current, "*")}>
                <em>I</em>
              </button>
              <button type="button" title="Sublinhado" style={toolbarBtnStyle} onClick={() => conteudoRef.current && wrapSelection(conteudoRef.current, "__")}>
                <u>S</u>
              </button>
              <label htmlFor="conteudoImagemInput" title="Inserir imagem" style={{ ...toolbarBtnStyle, opacity: enviandoImagemConteudo ? 0.6 : 1 }}>
                {enviandoImagemConteudo ? "…" : "🖼️"}
              </label>
              <input id="conteudoImagemInput" type="file" accept="image/*" disabled={enviandoImagemConteudo} onChange={onInsertImagemConteudo} style={{ display: "none" }} />
            </div>
            <textarea
              ref={conteudoRef}
              name="conteudo"
              required
              defaultValue={editing?.conteudo}
              placeholder="Texto completo do artigo, exibido na página do post..."
              style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px", minHeight: "160px", resize: "vertical" }}
            />
            <p style={{ fontSize: "11px", color: "#999", marginTop: "6px" }}>
              Selecione um trecho de texto e clique em B, I ou S para formatar. O botão 🖼️ insere uma imagem na posição do cursor.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Categoria</label>
              <select name="categoria" defaultValue={editing?.categoria ?? CATEGORIAS[0]} style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }}>
                {CATEGORIAS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Autor(a)</label>
              <input name="autorNome" type="text" defaultValue={editing?.autorNome} placeholder="Ex: Mariana Costa" style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" }} />
            </div>
          </div>
          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Capa do artigo</label>
            <label
              htmlFor="capaInput"
              onDrop={capa.onDrop}
              onDragOver={capa.onDragOver}
              style={{
                border: "2px dashed #BBB",
                borderRadius: "8px",
                padding: "20px",
                textAlign: "center",
                fontSize: "13px",
                color: "#666",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px",
                minHeight: "90px",
                background: capa.url ? `center / cover no-repeat url(${capa.url})` : "#F6F6F6",
              }}
            >
              {!capa.url && <div>{capa.uploading ? "Enviando..." : "🖼️ Arraste a capa aqui ou clique para selecionar"}</div>}
            </label>
            <input id="capaInput" type="file" accept="image/*" onChange={capa.onInputChange} style={{ display: "none" }} />
            {capa.error && <p style={{ fontSize: "12px", color: "#C0392B", marginTop: "6px" }}>{capa.error}</p>}
          </div>
          {erro && <p style={{ fontSize: "13px", color: "#C0392B", margin: 0 }}>{erro}</p>}
          <div style={{ display: "flex", gap: "10px" }}>
            {editing && (
              <button type="button" onClick={() => setEditingId(null)} style={{ flex: "0 0 auto", background: "white", border: "1px solid #DDD", color: "#262626", padding: "12px 20px", fontWeight: 600, borderRadius: "6px", fontSize: "14px" }}>
                Cancelar
              </button>
            )}
            <button type="submit" disabled={pending} style={{ flex: 1, background: "#009B3A", color: "white", padding: "12px", fontWeight: 700, borderRadius: "6px", fontSize: "14px", opacity: pending ? 0.7 : 1 }}>
              {pending ? "Salvando..." : editing ? "Salvar alterações" : "Publicar artigo"}
            </button>
          </div>
        </form>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {artigos.map((a) => (
            <div key={a.id} style={{ background: "white", borderRadius: "10px", padding: "16px", display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "6px",
                  flexShrink: 0,
                  background: a.capaUrl ? `center / cover no-repeat url(${a.capaUrl})` : "#E0E0E0",
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>{a.titulo}</div>
                <div style={{ fontSize: "12px", color: "#666" }}>{a.categoria} • {a.autorNome}</div>
              </div>
              <button onClick={() => setEditingId(a.id)} title="Editar artigo" style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", width: "32px", height: "32px", fontSize: "13px", color: "#002776", flexShrink: 0 }}>
                ✏️
              </button>
              <button onClick={() => onRemove(a.id)} title="Remover artigo" style={{ background: "white", border: "1px solid #DDD", borderRadius: "6px", width: "32px", height: "32px", fontSize: "13px", color: "#C0392B", flexShrink: 0 }}>
                ✕
              </button>
            </div>
          ))}
          {artigos.length === 0 && (
            <div style={{ background: "white", borderRadius: "10px", padding: "32px", textAlign: "center", color: "#666", fontSize: "14px" }}>
              Nenhum artigo publicado ainda.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

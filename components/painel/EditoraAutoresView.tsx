"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useImageUpload } from "@/hooks/useImageUpload";
import { brl } from "@/lib/format";
import {
  criarAutorEditora,
  salvarAutorEditora,
  removerAutorEditora,
  adicionarFotoAutorEditora,
  removerFotoAutorEditora,
  adicionarEventoAutorEditora,
  removerEventoAutorEditora,
  adicionarLivroAutorEditora,
  removerLivroAutorEditora,
} from "@/app/painel/editoraActions";
import { BIO_MAX_AUTOR_EDITORA, FOTOS_MAX_AUTOR_EDITORA, EVENTOS_MAX_AUTOR_EDITORA, LIVROS_MAX_AUTOR_EDITORA } from "@/lib/plans";
import { GENEROS } from "@/lib/genres";
import { MESES_EVENTO } from "@/lib/painelOptions";
import type { AutorDaEditoraPainel, DadosEditoraPainel } from "./types";

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "24px" };
const input: React.CSSProperties = { width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "6px", fontSize: "13px" };
const label: React.CSSProperties = { display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" };
const botaoVerde = (desativado: boolean): React.CSSProperties => ({ background: "#009B3A", color: "white", padding: "10px 18px", fontWeight: 700, borderRadius: "6px", fontSize: "13px", opacity: desativado ? 0.6 : 1 });
const botaoBranco: React.CSSProperties = { background: "white", border: "1px solid #DDD", color: "#002776", padding: "8px 14px", fontWeight: 600, borderRadius: "6px", fontSize: "12px" };

function CampoFoto({ upload, atual }: { upload: ReturnType<typeof useImageUpload>; atual?: string | null }) {
  const imagem = upload.url || atual || "";
  return (
    <div>
      <label style={label}>Foto do perfil</label>
      <label
        onDrop={upload.onDrop}
        onDragOver={upload.onDragOver}
        style={{
          border: "2px dashed #BBB",
          borderRadius: "8px",
          padding: "16px",
          textAlign: "center",
          fontSize: "13px",
          color: "#666",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "90px",
          background: imagem ? `center / cover no-repeat url(${imagem})` : "#F6F6F6",
        }}
      >
        {!imagem && (upload.uploading ? "Enviando..." : "📷 Clique ou arraste a foto aqui")}
        <input type="file" accept="image/*" onChange={upload.onInputChange} style={{ display: "none" }} />
      </label>
      {upload.error && <p style={{ fontSize: "12px", color: "#C0392B", marginTop: "6px" }}>{upload.error}</p>}
    </div>
  );
}

function NovoAutor({ aoCriar }: { aoCriar: () => void }) {
  const foto = useImageUpload("avatars");
  const [pending, startTransition] = useTransition();
  const [erro, setErro] = useState("");
  const [bio, setBio] = useState("");

  return (
    <form
      action={(fd) => {
        fd.set("fotoUrl", foto.url);
        setErro("");
        startTransition(async () => {
          const r = await criarAutorEditora(fd);
          if (r.error) {
            setErro(r.error);
            return;
          }
          foto.setUrl("");
          setBio("");
          aoCriar();
        });
      }}
      style={{ ...card, display: "flex", flexDirection: "column", gap: "14px" }}
    >
      <div style={{ fontWeight: 700, color: "#002776" }}>➕ Cadastrar autor da editora</div>
      <div>
        <label style={label}>Nome do autor</label>
        <input name="nome" type="text" required maxLength={120} placeholder="Nome completo" style={input} />
      </div>
      <CampoFoto upload={foto} />
      <div>
        <label style={label}>Minibiografia</label>
        <textarea name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={BIO_MAX_AUTOR_EDITORA} rows={4} placeholder="Conte em poucas palavras quem é o autor." style={{ ...input, resize: "vertical" }} />
        <div style={{ fontSize: "11px", color: "#999", textAlign: "right" }}>{bio.length}/{BIO_MAX_AUTOR_EDITORA}</div>
      </div>
      {erro && <p style={{ fontSize: "12px", color: "#C0392B" }}>{erro}</p>}
      <button type="submit" disabled={pending || foto.uploading} style={botaoVerde(pending || foto.uploading)}>
        {pending ? "Cadastrando..." : "Cadastrar autor"}
      </button>
    </form>
  );
}

function AutorCard({ autor, vendeLivros }: { autor: AutorDaEditoraPainel; vendeLivros: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [pending, startTransition] = useTransition();
  const [erro, setErro] = useState("");
  const [bio, setBio] = useState(autor.bio);
  const fotoPerfil = useImageUpload("avatars", autor.fotoUrl ?? "");
  const fotoGaleria = useImageUpload("galeria-pessoal");
  const capaLivro = useImageUpload("capas");

  function executar(acao: () => Promise<{ error?: string }>, depois?: () => void) {
    setErro("");
    startTransition(async () => {
      const r = await acao();
      if (r.error) {
        setErro(r.error);
        return;
      }
      depois?.();
      router.refresh();
    });
  }

  return (
    <div style={{ ...card, display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
        <div style={{ width: "56px", height: "56px", borderRadius: "50%", flexShrink: 0, background: autor.fotoUrl ? `center / cover no-repeat url(${autor.fotoUrl})` : "#E0E0E0" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: "15px" }}>{autor.nome}</div>
          <div style={{ fontSize: "12px", color: "#666" }}>
            {autor.livros.length}/{LIVROS_MAX_AUTOR_EDITORA} livros · {autor.fotos.length}/{FOTOS_MAX_AUTOR_EDITORA} fotos · {autor.eventos.length}/{EVENTOS_MAX_AUTOR_EDITORA} eventos
          </div>
        </div>
        <Link href={autor.href} target="_blank" style={{ ...botaoBranco, textDecoration: "none" }}>Ver perfil ↗</Link>
        <button type="button" onClick={() => setAberto(!aberto)} style={botaoBranco}>{aberto ? "Fechar" : "Editar"}</button>
      </div>

      {aberto && (
        <div style={{ display: "flex", flexDirection: "column", gap: "22px", borderTop: "1px solid #EEE", paddingTop: "16px" }}>
          <form
            action={(fd) => {
              fd.set("fotoUrl", fotoPerfil.url);
              executar(() => salvarAutorEditora(autor.id, fd));
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div style={{ fontWeight: 700, color: "#002776" }}>Perfil</div>
            <div>
              <label style={label}>Nome</label>
              <input name="nome" type="text" required maxLength={120} defaultValue={autor.nome} style={input} />
            </div>
            <CampoFoto upload={fotoPerfil} atual={autor.fotoUrl} />
            <div>
              <label style={label}>Minibiografia</label>
              <textarea name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={BIO_MAX_AUTOR_EDITORA} rows={4} style={{ ...input, resize: "vertical" }} />
              <div style={{ fontSize: "11px", color: "#999", textAlign: "right" }}>{bio.length}/{BIO_MAX_AUTOR_EDITORA}</div>
            </div>
            <button type="submit" disabled={pending || fotoPerfil.uploading} style={{ ...botaoVerde(pending || fotoPerfil.uploading), alignSelf: "flex-start" }}>Salvar perfil</button>
          </form>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ fontWeight: 700, color: "#002776" }}>Galeria de fotos ({autor.fotos.length}/{FOTOS_MAX_AUTOR_EDITORA})</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: "10px" }}>
              {autor.fotos.map((f) => (
                <div key={f.id} style={{ border: "1px solid #EEE", borderRadius: "8px", overflow: "hidden" }}>
                  <div style={{ aspectRatio: "4/3", background: `center / cover no-repeat url(${f.url})` }} />
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 8px" }}>
                    <span style={{ flex: 1, fontSize: "11px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.titulo}</span>
                    <button type="button" title="Remover foto" onClick={() => executar(() => removerFotoAutorEditora(autor.id, f.id))} style={{ color: "#C0392B", fontSize: "12px" }}>✕</button>
                  </div>
                </div>
              ))}
            </div>
            {autor.fotos.length < FOTOS_MAX_AUTOR_EDITORA && (
              <form
                action={(fd) => {
                  fd.set("url", fotoGaleria.url);
                  executar(() => adicionarFotoAutorEditora(autor.id, fd), () => fotoGaleria.setUrl(""));
                }}
                style={{ display: "flex", flexDirection: "column", gap: "10px" }}
              >
                <input name="titulo" type="text" maxLength={120} placeholder="Título da foto (ex.: Lançamento na Bienal)" style={input} />
                <label
                  onDrop={fotoGaleria.onDrop}
                  onDragOver={fotoGaleria.onDragOver}
                  style={{ border: "2px dashed #BBB", borderRadius: "8px", padding: "14px", textAlign: "center", fontSize: "13px", color: "#666", cursor: "pointer", minHeight: "70px", display: "flex", alignItems: "center", justifyContent: "center", background: fotoGaleria.url ? `center / cover no-repeat url(${fotoGaleria.url})` : "#F6F6F6" }}
                >
                  {!fotoGaleria.url && (fotoGaleria.uploading ? "Enviando..." : "📷 Clique ou arraste a foto aqui")}
                  <input type="file" accept="image/*" onChange={fotoGaleria.onInputChange} style={{ display: "none" }} />
                </label>
                {fotoGaleria.error && <p style={{ fontSize: "12px", color: "#C0392B" }}>{fotoGaleria.error}</p>}
                <button type="submit" disabled={pending || fotoGaleria.uploading || !fotoGaleria.url} style={{ ...botaoVerde(pending || fotoGaleria.uploading || !fotoGaleria.url), alignSelf: "flex-start" }}>Adicionar foto</button>
              </form>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ fontWeight: 700, color: "#002776" }}>Agenda de eventos ({autor.eventos.length}/{EVENTOS_MAX_AUTOR_EDITORA})</div>
            {autor.eventos.map((e) => (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: "10px", border: "1px solid #EEE", borderRadius: "8px", padding: "8px 12px" }}>
                <div style={{ flex: 1, fontSize: "13px" }}>
                  <strong>{e.nome}</strong> · {String(e.diaInicio).padStart(2, "0")}/{e.mes}/{e.ano} · {e.local}
                </div>
                <button type="button" title="Remover evento" onClick={() => executar(() => removerEventoAutorEditora(autor.id, e.id))} style={{ color: "#C0392B", fontSize: "12px" }}>✕</button>
              </div>
            ))}
            {autor.eventos.length < EVENTOS_MAX_AUTOR_EDITORA && (
              <form action={(fd) => executar(() => adicionarEventoAutorEditora(autor.id, fd))} style={{ display: "flex", flexDirection: "column", gap: "10px" }} key={autor.eventos.length}>
                <input name="nome" type="text" required maxLength={120} placeholder="Nome do evento" style={input} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                  <input name="diaInicio" type="number" required min={1} max={31} placeholder="Dia" style={input} />
                  <select name="mes" defaultValue="JAN" style={input}>
                    {MESES_EVENTO.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                  <input name="ano" type="number" required min={new Date().getFullYear()} defaultValue={new Date().getFullYear()} style={input} />
                </div>
                <input name="local" type="text" required maxLength={200} placeholder="Local (ex.: Bienal do Livro – Rio de Janeiro)" style={input} />
                <button type="submit" disabled={pending} style={{ ...botaoVerde(pending), alignSelf: "flex-start" }}>Adicionar evento</button>
              </form>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ fontWeight: 700, color: "#002776" }}>Livros ({autor.livros.length}/{LIVROS_MAX_AUTOR_EDITORA})</div>
            <p style={{ fontSize: "12px", color: "#666", margin: 0 }}>{vendeLivros ? "Os livros ficam na página do autor e na vitrine de Livros e são vendidos pela plataforma. O pagamento cai na conta da editora (comissão de 10%), que repassa ao autor." : "Os livros ficam na página do autor e na vitrine de Livros, só para divulgação: não têm preço e não são vendidos pela plataforma."}</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: "10px" }}>
              {autor.livros.map((l) => (
                <div key={l.id} style={{ border: "1px solid #EEE", borderRadius: "8px", overflow: "hidden" }}>
                  <div style={{ aspectRatio: "3/4", background: l.capaUrl ? `center / contain no-repeat url(${l.capaUrl}) #F6F6F6` : "#E0E0E0" }} />
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 8px" }}>
                    <span style={{ flex: 1, fontSize: "11px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.titulo}{vendeLivros ? ` · ${brl(l.precoCentavos)}` : ""}</span>
                    <button type="button" title="Remover livro" onClick={() => executar(() => removerLivroAutorEditora(autor.id, l.id))} style={{ color: "#C0392B", fontSize: "12px" }}>✕</button>
                  </div>
                </div>
              ))}
            </div>
            {autor.livros.length < LIVROS_MAX_AUTOR_EDITORA && (
              <form
                action={(fd) => {
                  fd.set("capaUrl", capaLivro.url);
                  fd.set("capaLargura", String(capaLivro.width ?? ""));
                  fd.set("capaAltura", String(capaLivro.height ?? ""));
                  executar(() => adicionarLivroAutorEditora(autor.id, fd), () => capaLivro.setUrl(""));
                }}
                style={{ display: "flex", flexDirection: "column", gap: "10px" }}
                key={autor.livros.length}
              >
                <input name="titulo" type="text" required maxLength={200} placeholder="Título do livro" style={input} />
                <select name="genero" defaultValue={GENEROS[0]} style={input}>
                  {GENEROS.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <textarea name="descricao" maxLength={3000} rows={3} placeholder="Sinopse (opcional)" style={{ ...input, resize: "vertical" }} />
                {vendeLivros && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <input name="preco" type="text" inputMode="decimal" required placeholder="Preço (ex.: 39,90)" style={input} />
                    <input name="estoque" type="number" min={1} max={100000} required placeholder="Estoque (unidades)" style={input} />
                  </div>
                )}
                <label
                  onDrop={capaLivro.onDrop}
                  onDragOver={capaLivro.onDragOver}
                  style={{ border: "2px dashed #BBB", borderRadius: "8px", padding: "14px", textAlign: "center", fontSize: "13px", color: "#666", cursor: "pointer", minHeight: "70px", display: "flex", alignItems: "center", justifyContent: "center", background: capaLivro.url ? `center / contain no-repeat url(${capaLivro.url}) #F6F6F6` : "#F6F6F6" }}
                >
                  {!capaLivro.url && (capaLivro.uploading ? "Enviando..." : "📕 Clique ou arraste a capa aqui")}
                  <input type="file" accept="image/*" onChange={capaLivro.onInputChange} style={{ display: "none" }} />
                </label>
                {capaLivro.error && <p style={{ fontSize: "12px", color: "#C0392B" }}>{capaLivro.error}</p>}
                <button type="submit" disabled={pending || capaLivro.uploading} style={{ ...botaoVerde(pending || capaLivro.uploading), alignSelf: "flex-start" }}>Adicionar livro</button>
              </form>
            )}
          </div>

          {erro && <p style={{ fontSize: "12px", color: "#C0392B" }}>{erro}</p>}

          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`Remover ${autor.nome}? O perfil, a galeria e a agenda dele serão apagados. Isso não pode ser desfeito.`)) {
                executar(() => removerAutorEditora(autor.id));
              }
            }}
            style={{ alignSelf: "flex-start", color: "#C0392B", border: "1px solid #E7B4AE", background: "white", padding: "8px 14px", borderRadius: "6px", fontSize: "12px", fontWeight: 600 }}
          >
            Remover este autor
          </button>
        </div>
      )}
    </div>
  );
}

export default function EditoraAutoresView({ dados }: { dados: DadosEditoraPainel }) {
  const router = useRouter();
  const cheio = dados.autores.length >= dados.limiteAutores;

  return (
    <div>
      <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "8px" }}>Autores da editora</h2>
      <p style={{ fontSize: "14px", color: "#444", lineHeight: 1.6, marginBottom: "20px" }}>
        Seu plano permite cadastrar até <strong>{dados.limiteAutores} autores</strong>. Cada um tem página própria no site, com foto, minibiografia, até {LIVROS_MAX_AUTOR_EDITORA} livros ({dados.vendeLivros ? "vendidos pela plataforma, com o pagamento na conta da editora" : "só para divulgação"}), até {FOTOS_MAX_AUTOR_EDITORA} fotos na galeria e até {EVENTOS_MAX_AUTOR_EDITORA} eventos na agenda. {dados.vendeLivros ? "A venda cai na conta da editora, que repassa aos autores." : "Os autores da editora não vendem livros pela plataforma."}
        Você cadastrou {dados.autores.length} de {dados.limiteAutores}.
      </p>
      <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: "20px", alignItems: "start" }}>
        {cheio ? (
          <div style={{ ...card, fontSize: "14px", color: "#666" }}>Você chegou ao limite de {dados.limiteAutores} autores. Para cadastrar outro, remova um dos existentes.</div>
        ) : (
          <NovoAutor aoCriar={() => router.refresh()} />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {dados.autores.map((a) => (
            <AutorCard key={a.id} autor={a} vendeLivros={dados.vendeLivros} />
          ))}
          {dados.autores.length === 0 && <div style={{ ...card, textAlign: "center", color: "#666", fontSize: "14px" }}>Nenhum autor cadastrado ainda.</div>}
        </div>
      </div>
    </div>
  );
}

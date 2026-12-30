"use client";

import { useState } from "react";
import { upload } from "@vercel/blob/client";
import TurnstileWidget from "@/components/TurnstileWidget";
import { enviarInscricaoPremioNacional, iniciarEnvioPremioNacional } from "@/app/premio-nacional/actions";
import { validarCpf } from "@/lib/cpf";
import { MENSAGEM_VERIFICACAO_INDISPONIVEL, erroDoTurnstile, reiniciarTurnstile, aguardarTokenTurnstile, ultimoErroTurnstile } from "@/lib/turnstileCliente";
import {
  PREMIO_NACIONAL_BIOGRAFIA,
  PREMIO_NACIONAL_CARACTERES_MAX,
  PREMIO_NACIONAL_CARACTERES_MIN,
  PREMIO_NACIONAL_GENEROS,
  PREMIO_NACIONAL_MANUSCRITO,
  PREMIO_NACIONAL_SINOPSE,
  PREMIO_NACIONAL_VALOR_CENTAVOS,
  PREMIO_NACIONAL_WHATSAPP,
  PREMIO_NACIONAL_WHATSAPP_LINK,
  UFS_BRASIL,
  caminhoManuscritoPremioNacional,
  extensaoDoManuscrito,
  tipoDoManuscrito,
  validarAutorPremioNacional,
  validarDeclaracoesPremioNacional,
  validarObraPremioNacional,
  validarManuscrito,
  type DeclaracoesPremioNacional,
  type FormaPagamentoPremioNacional,
} from "@/lib/premioNacional";

const VALOR_TEXTO = (PREMIO_NACIONAL_VALOR_CENTAVOS / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const TEM_ANTI_ROBO = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

const campo: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "14px", background: "white" };
const rotulo: React.CSSProperties = { display: "block", fontSize: "14px", fontWeight: 600, marginBottom: "6px" };
const dica: React.CSSProperties = { fontSize: "12px", color: "#666", margin: "6px 0 0", lineHeight: 1.5 };
const NOMES_PASSOS = ["A obra", "O autor", "Declarações e pagamento"];

const vazio = { nome: "", nomeArtistico: "", email: "", telefone: "", cidade: "", uf: "", titulo: "", genero: "", sinopse: "", biografia: "", coautoria: false, coautores: "" };
const declaracoesVazias: DeclaracoesPremioNacional = { autoriaIneditismo: false, autorizacaoCoautores: false, regulamento: false, dados: false };

export default function InscricaoPremioNacionalForm() {
  const [passo, setPasso] = useState(0);
  const [dados, setDados] = useState(vazio);
  const [declaracoes, setDeclaracoes] = useState(declaracoesVazias);
  const [manuscrito, setManuscrito] = useState<File | undefined>();
  const [forma, setForma] = useState<FormaPagamentoPremioNacional>("pix");
  const [cpf, setCpf] = useState("");
  const [erro, setErro] = useState("");
  // Trocar esta chave remonta o widget do anti-robô (sem mexer nos campos nem no arquivo já escolhido).
  const [chaveVerificacao, setChaveVerificacao] = useState(0);
  const [enviando, setEnviando] = useState("");

  const mudar = <K extends keyof typeof vazio>(k: K, v: (typeof vazio)[K]) => {
    setDados((d) => ({ ...d, [k]: v }));
    setErro("");
  };

  /** Problema do passo atual (ou null). O passo 0 confere a obra e o arquivo; o 1, o autor; o 2, as declarações e o CPF. */
  function problemaDoPasso(p: number): string | null {
    if (p === 0) {
      const obra = validarObraPremioNacional(dados);
      if (obra) return obra;
      if (!manuscrito) return "Anexe o manuscrito completo.";
      return validarManuscrito(manuscrito.name, manuscrito.size);
    }
    if (p === 1) return validarAutorPremioNacional(dados);
    const dec = validarDeclaracoesPremioNacional(declaracoes, dados.coautoria);
    if (dec) return dec;
    if (!validarCpf(cpf)) return "Informe um CPF válido para o pagamento.";
    return null;
  }

  function avancar() {
    const p = problemaDoPasso(passo);
    if (p) return setErro(p);
    setErro("");
    setPasso(passo + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (enviando || passo !== 2) return;
    const p = problemaDoPasso(0) ?? problemaDoPasso(1) ?? problemaDoPasso(2);
    if (p) return setErro(p);
    if (!manuscrito) return setErro("Anexe o manuscrito completo.");
    setErro("");

    try {
      // Sem o token do anti-robô o servidor recusaria o envio: espera o widget terminar (alguns segundos) e, se não vier, avisa antes de subir arquivos grandes.
      setEnviando("Verificando...");
      const token = TEM_ANTI_ROBO ? await aguardarTokenTurnstile() : null;
      if (TEM_ANTI_ROBO && !token) {
        setErro(MENSAGEM_VERIFICACAO_INDISPONIVEL);
        return;
      }
      const inicio = await iniciarEnvioPremioNacional(token);
      reiniciarTurnstile();
      if (inicio.error || !inicio.sessao) {
        setErro(inicio.error ?? "Não foi possível iniciar o envio.");
        return;
      }
      const sessao = inicio.sessao;

      const ext = extensaoDoManuscrito(manuscrito.name) as string;
      setEnviando("Enviando o manuscrito: 0%");
      await upload(caminhoManuscritoPremioNacional(sessao.pasta, ext), manuscrito, {
        access: "private",
        handleUploadUrl: "/api/premio-nacional/upload",
        clientPayload: JSON.stringify(sessao),
        contentType: tipoDoManuscrito(ext) ?? undefined,
        multipart: manuscrito.size > 8 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setEnviando(`Enviando o manuscrito: ${Math.round(percentage)}%`),
      });

      setEnviando("Conferindo o manuscrito...");
      const r = await enviarInscricaoPremioNacional(dados, declaracoes, sessao, manuscrito.name, { forma, cpf });
      if (r.error || !r.ok || !r.pagamentoUrl) {
        setErro(r.error ?? "Não foi possível enviar a inscrição.");
        return;
      }
      setEnviando("Abrindo o pagamento...");
      // Pix ou cartão: a Asaas recebe o pagamento e devolve a pessoa para /premio-nacional/obrigado.
      window.location.href = r.pagamentoUrl;
    } catch (err) {
      console.error("[premio-nacional] Falha no envio:", err);
      setErro(erroDoTurnstile(err) ? MENSAGEM_VERIFICACAO_INDISPONIVEL : err instanceof Error && err.message ? err.message : "O envio falhou. Confira a sua conexão e tente de novo.");
    } finally {
      setEnviando("");
    }
  }

  const texto = (id: string, k: keyof typeof vazio, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input id={id} value={dados[k] as string} onChange={(ev) => mudar(k, ev.target.value as never)} style={campo} {...props} />
  );

  return (
    <form onSubmit={enviar} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <h2 style={{ fontSize: "20px", fontWeight: 700, color: "#002776", margin: 0 }}>Ficha de inscrição</h2>
      <ol style={{ display: "flex", gap: "8px", listStyle: "none", margin: 0, padding: 0, flexWrap: "wrap" }} aria-label="Passos da inscrição">
        {NOMES_PASSOS.map((n, i) => (
          <li key={n} aria-current={i === passo ? "step" : undefined} style={{ flex: "1 1 140px", padding: "8px 10px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, background: i === passo ? "#002776" : i < passo ? "#E3EAF7" : "#F0F0F0", color: i === passo ? "white" : "#444" }}>
            {i + 1}. {n}
          </li>
        ))}
      </ol>

      {passo === 0 && (
        <>
          <div>
            <label htmlFor="pn-titulo" style={rotulo}>Título da obra *</label>
            {texto("pn-titulo", "titulo", { required: true, maxLength: 200 })}
          </div>
          <div>
            <label htmlFor="pn-genero" style={rotulo}>Gênero literário *</label>
            <select id="pn-genero" value={dados.genero} onChange={(ev) => mudar("genero", ev.target.value)} style={campo}>
              <option value="">Escolha...</option>
              {PREMIO_NACIONAL_GENEROS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <p style={dica}>Serão selecionados cinco manuscritos no total, independentemente do gênero.</p>
          </div>
          <div>
            <label htmlFor="pn-sinopse" style={rotulo}>Sinopse da obra * <span style={{ fontWeight: 400, color: "#666" }}>({dados.sinopse.trim().length}/{PREMIO_NACIONAL_SINOPSE.max})</span></label>
            <textarea id="pn-sinopse" rows={6} maxLength={PREMIO_NACIONAL_SINOPSE.max} value={dados.sinopse} onChange={(ev) => mudar("sinopse", ev.target.value)} style={{ ...campo, resize: "vertical", fontFamily: "inherit" }} />
          </div>
          <div>
            <label htmlFor="pn-manuscrito" style={rotulo}>
              {PREMIO_NACIONAL_MANUSCRITO.rotulo} * <span style={{ fontWeight: 400, color: "#666" }}>({PREMIO_NACIONAL_MANUSCRITO.dica})</span>
            </label>
            <input
              id="pn-manuscrito"
              type="file"
              className="arquivo-premio"
              accept={PREMIO_NACIONAL_MANUSCRITO.extensoes.map((x) => `.${x}`).join(",")}
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                setManuscrito(f);
                setErro(f ? validarManuscrito(f.name, f.size) ?? "" : "");
              }}
              style={{ ...campo, padding: "8px" }}
            />
            <p style={dica}>
              O edital prevê manuscritos de {PREMIO_NACIONAL_CARACTERES_MIN.toLocaleString("pt-BR")} a {PREMIO_NACIONAL_CARACTERES_MAX.toLocaleString("pt-BR")} caracteres, contando os espaços. Sua inscrição segue normalmente e a banca analisa a obra.
            </p>
          </div>
          <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "14px", cursor: "pointer" }}>
            <input type="checkbox" checked={dados.coautoria} onChange={(ev) => mudar("coautoria", ev.target.checked)} style={{ marginTop: "3px" }} />
            <span>A obra tem coautores. <span style={{ color: "#666" }}>Só você, que faz a inscrição, é a pessoa contemplada; os coautores entram nos créditos da publicação (edital, cláusula 9).</span></span>
          </label>
          {dados.coautoria && (
            <div>
              <label htmlFor="pn-coautores" style={rotulo}>Nome dos coautores *</label>
              {texto("pn-coautores", "coautores", { maxLength: 500 })}
            </div>
          )}
        </>
      )}

      {passo === 1 && (
        <>
          <div>
            <label htmlFor="pn-nome" style={rotulo}>Nome completo *</label>
            {texto("pn-nome", "nome", { autoComplete: "name", required: true, maxLength: 150 })}
          </div>
          <div>
            <label htmlFor="pn-artistico" style={rotulo}>Nome artístico *</label>
            {texto("pn-artistico", "nomeArtistico", { required: true, maxLength: 150 })}
            <p style={dica}>É o nome que aparece na publicação. Se for o mesmo, repita o nome completo.</p>
          </div>
          <div>
            <label htmlFor="pn-email" style={rotulo}>E-mail de contato *</label>
            {texto("pn-email", "email", { type: "email", autoComplete: "email", required: true, maxLength: 200 })}
          </div>
          <div>
            <label htmlFor="pn-telefone" style={rotulo}>Telefone / WhatsApp com DDD *</label>
            {texto("pn-telefone", "telefone", { type: "tel", autoComplete: "tel", inputMode: "tel", required: true, maxLength: 30, placeholder: "(00) 00000-0000" })}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: "12px" }}>
            <div>
              <label htmlFor="pn-cidade" style={rotulo}>Cidade *</label>
              {texto("pn-cidade", "cidade", { autoComplete: "address-level2", required: true, maxLength: 100 })}
            </div>
            <div>
              <label htmlFor="pn-uf" style={rotulo}>Estado *</label>
              <select id="pn-uf" value={dados.uf} onChange={(ev) => mudar("uf", ev.target.value)} style={campo}>
                <option value="">UF</option>
                {UFS_BRASIL.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="pn-bio" style={rotulo}>Breve apresentação biográfica * <span style={{ fontWeight: 400, color: "#666" }}>({dados.biografia.trim().length}/{PREMIO_NACIONAL_BIOGRAFIA.max})</span></label>
            <textarea id="pn-bio" rows={5} maxLength={PREMIO_NACIONAL_BIOGRAFIA.max} value={dados.biografia} onChange={(ev) => mudar("biografia", ev.target.value)} style={{ ...campo, resize: "vertical", fontFamily: "inherit" }} />
          </div>
        </>
      )}

      {passo === 2 && (
        <>
          <fieldset style={{ border: "1px solid #E0E0E0", borderRadius: "8px", padding: "16px", margin: 0 }}>
            <legend style={{ ...rotulo, padding: "0 8px", marginBottom: 0 }}>Declarações *</legend>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {[
                ["autoriaIneditismo", "Declaro que sou o autor (ou um dos autores legítimos) deste manuscrito, que ele é integralmente inédito e original, e que respeito os direitos autorais de terceiros (edital, cláusula 5)."],
                ...(dados.coautoria ? [["autorizacaoCoautores", "Declaro que tenho a autorização dos demais coautores para submeter o manuscrito ao prêmio e viabilizar sua publicação nas condições do edital (cláusula 9.6)."]] : []),
                ["regulamento", "Li e aceito integralmente o regulamento do 1º Prêmio de Literatura Nacional Independente (Edital nº 01/2027)."],
                ["dados", "Autorizo o uso dos meus dados e do meu manuscrito pela organização para a avaliação, o contato e a publicação, nas condições do edital."],
              ].map(([k, t]) => (
                <label key={k} style={{ display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "14px", cursor: "pointer", lineHeight: 1.5 }}>
                  <input type="checkbox" checked={declaracoes[k as keyof DeclaracoesPremioNacional]} onChange={(ev) => { setDeclaracoes((d) => ({ ...d, [k]: ev.target.checked })); setErro(""); }} style={{ marginTop: "3px" }} />
                  <span>{t}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset style={{ border: "1px solid #E0E0E0", borderRadius: "8px", padding: "16px", margin: 0 }}>
            <legend style={{ ...rotulo, padding: "0 8px", marginBottom: 0 }}>Pagamento da taxa de inscrição ({VALOR_TEXTO}) *</legend>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "14px", cursor: "pointer" }}>
                <input type="radio" name="forma-pagamento" checked={forma === "pix"} onChange={() => setForma("pix")} style={{ marginTop: "3px" }} />
                <span><b>Pix, pela plataforma</b><br /><span style={{ color: "#555" }}>Você recebe o QR Code e o Pix copia e cola em uma página segura e a inscrição é confirmada na hora.</span></span>
              </label>
              <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "14px", cursor: "pointer" }}>
                <input type="radio" name="forma-pagamento" checked={forma === "cartao"} onChange={() => setForma("cartao")} style={{ marginTop: "3px" }} />
                <span><b>Cartão de crédito à vista, pela plataforma</b><br /><span style={{ color: "#555" }}>Você paga em uma página segura e a inscrição é confirmada na hora.</span></span>
              </label>
            </div>
            <div style={{ marginTop: "16px" }}>
              <label htmlFor="pn-cpf" style={rotulo}>CPF de quem vai pagar * <span style={{ fontWeight: 400, color: "#666" }}>(exigido pela operadora de pagamento)</span></label>
              <input id="pn-cpf" type="text" inputMode="numeric" autoComplete="off" maxLength={14} value={cpf} onChange={(ev) => { setCpf(ev.target.value); setErro(""); }} placeholder="000.000.000-00" style={campo} />
              <p style={dica}>
                A inscrição só é efetivada com o pagamento confirmado. A taxa não é reembolsada em caso de desistência (edital, 6.10). Dúvidas ou estorno: WhatsApp {PREMIO_NACIONAL_WHATSAPP}.
              </p>
            </div>
          </fieldset>

          <TurnstileWidget key={chaveVerificacao} />
        </>
      )}

      {erro === MENSAGEM_VERIFICACAO_INDISPONIVEL ? (
        <div role="alert" style={{ background: "#FDECEA", color: "#B71C1C", padding: "12px 14px", borderRadius: "6px", fontSize: "14px", lineHeight: 1.55 }}>
          <div>{erro}</div>
          {ultimoErroTurnstile() && <div style={{ marginTop: "8px", fontSize: "12px", color: "#444" }}>Código técnico: {ultimoErroTurnstile()}</div>}
          <div style={{ marginTop: "10px", color: "#444" }}>
            Se não conseguir, fale com a organização pelo WhatsApp{" "}
            <a href={PREMIO_NACIONAL_WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" style={{ color: "#002776", fontWeight: 600, textDecoration: "underline" }}>{PREMIO_NACIONAL_WHATSAPP}</a>.
          </div>
          <button type="button" onClick={() => { setChaveVerificacao((k) => k + 1); setErro(""); }} style={{ marginTop: "12px", background: "white", color: "#002776", border: "1px solid #002776", padding: "9px 18px", borderRadius: "6px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}>
            Tentar de novo
          </button>
        </div>
      ) : (
        erro && <div role="alert" style={{ background: "#FDECEA", color: "#B71C1C", padding: "12px 14px", borderRadius: "6px", fontSize: "14px" }}>{erro}</div>
      )}

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
        {passo > 0 && (
          <button type="button" disabled={!!enviando} onClick={() => { setPasso(passo - 1); setErro(""); }} style={{ background: "white", color: "#002776", border: "1px solid #002776", padding: "14px 22px", borderRadius: "6px", fontSize: "15px", fontWeight: 600, cursor: "pointer" }}>
            Voltar
          </button>
        )}
        {passo < 2 ? (
          <button type="button" onClick={avancar} style={{ flex: 1, background: "#002776", color: "white", border: "none", padding: "14px 24px", borderRadius: "6px", fontSize: "15px", fontWeight: 700, cursor: "pointer" }}>
            Continuar
          </button>
        ) : (
          <button type="submit" disabled={!!enviando} style={{ flex: 1, background: enviando ? "#8a98b8" : "#002776", color: "white", border: "none", padding: "14px 24px", borderRadius: "6px", fontSize: "15px", fontWeight: 700, cursor: enviando ? "wait" : "pointer" }}>
            {enviando || `Enviar e pagar ${VALOR_TEXTO} no ${forma === "pix" ? "Pix" : "cartão"}`}
          </button>
        )}
      </div>
    </form>
  );
}

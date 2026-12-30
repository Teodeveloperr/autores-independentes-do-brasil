"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PREMIO_CATEGORIAS, PREMIO_VALOR_CENTAVOS } from "@/lib/premio";
import { PREMIO_NACIONAL_ENCERRAMENTO, PREMIO_NACIONAL_VALOR_CENTAVOS } from "@/lib/premioNacional";
import { brl } from "@/lib/format";

// Pop-up da home sobre os dois prêmios. Abre 2 segundos depois da entrada, em toda visita (mesma decisão do pop-up do e-book,
// que ele substituiu na home): não guarda nada no navegador. O visitante alterna entre os dois prêmios (troca sozinho a cada 6 s
// até ele mexer), vê a contagem regressiva até o fim das inscrições e vai direto para o formulário certo.
// Fecha com o X, Esc, clique fora ou "Agora não". Respeita "reduzir movimento" do sistema.

type Premio = {
  id: string;
  aba: string;
  titulo: string;
  chamada: string;
  fatos: Array<[string, string]>;
  href: string;
  encerramento: Date;
};

const PREMIOS: Premio[] = [
  {
    id: "literatura",
    aba: "Prêmio de Literatura",
    titulo: "1º Prêmio de Literatura Autores do Brasil 2027",
    chamada: `${PREMIO_CATEGORIAS.length} categorias para o seu texto brilhar: conto, crônica, poesia, romance, quadrinhos, infantil/juvenil e mais.`,
    fatos: [
      ["Inscrição", `${brl(PREMIO_VALOR_CENTAVOS)} por categoria`],
      ["Como pagar", "Pix ou cartão, pela plataforma"],
    ],
    href: "/premio",
    encerramento: new Date("2027-01-24T23:59:59-03:00"),
  },
  {
    id: "nacional",
    aba: "Prêmio Autor Independente",
    titulo: "1º Prêmio de Literatura Nacional Independente",
    chamada: "Edital 01/2027 para autores independentes de todo o Brasil. Inscreva a sua obra online, sem sair de casa.",
    fatos: [
      ["Inscrição", `${brl(PREMIO_NACIONAL_VALOR_CENTAVOS)} por obra`],
      ["Como pagar", "Pix ou cartão, pela plataforma"],
    ],
    href: "/premio-nacional",
    encerramento: PREMIO_NACIONAL_ENCERRAMENTO,
  },
];

const INTERVALO_TROCA_MS = 6000;

function restante(alvo: Date, agora: number) {
  const total = Math.max(0, alvo.getTime() - agora);
  return {
    dias: Math.floor(total / 86_400_000),
    horas: Math.floor((total % 86_400_000) / 3_600_000),
    minutos: Math.floor((total % 3_600_000) / 60_000),
    segundos: Math.floor((total % 60_000) / 1000),
  };
}

const CSS = `
@keyframes pp-fundo { from { opacity: 0 } to { opacity: 1 } }
@keyframes pp-entra { 0% { opacity: 0; transform: translateY(40px) scale(.88) rotate(-1deg) } 60% { opacity: 1; transform: translateY(-6px) scale(1.02) rotate(0) } 100% { opacity: 1; transform: translateY(0) scale(1) } }
@keyframes pp-flutua { 0%,100% { transform: translateY(0) rotate(-4deg) } 50% { transform: translateY(-10px) rotate(4deg) } }
@keyframes pp-brilho { 0%,100% { opacity: .35; transform: scale(.8) } 50% { opacity: 1; transform: scale(1.25) } }
@keyframes pp-cai { 0% { transform: translateY(-20px) rotate(0); opacity: 0 } 10% { opacity: 1 } 100% { transform: translateY(420px) rotate(540deg); opacity: 0 } }
@keyframes pp-troca { from { opacity: 0; transform: translateX(18px) } to { opacity: 1; transform: translateX(0) } }
@keyframes pp-pulsa { 0% { box-shadow: 0 0 0 0 rgba(0,155,58,.55) } 70% { box-shadow: 0 0 0 16px rgba(0,155,58,0) } 100% { box-shadow: 0 0 0 0 rgba(0,155,58,0) } }
@keyframes pp-giro { from { background-position: 0% 50% } to { background-position: 200% 50% } }
@keyframes pp-barra { from { transform: scaleX(0) } to { transform: scaleX(1) } }
.pp-fundo { animation: pp-fundo .35s ease-out both }
.pp-caixa { animation: pp-entra .7s cubic-bezier(.2,.9,.3,1.2) both }
.pp-trofeu { animation: pp-flutua 3.2s ease-in-out infinite; filter: drop-shadow(0 8px 14px rgba(0,0,0,.35)) }
.pp-brilho { animation: pp-brilho 2.4s ease-in-out infinite }
.pp-confete { animation: pp-cai linear infinite }
.pp-conteudo { animation: pp-troca .45s ease-out both }
.pp-cta { animation: pp-pulsa 2s infinite; transition: transform .15s ease, filter .15s ease }
.pp-cta:hover { transform: translateY(-2px) scale(1.03); filter: brightness(1.08) }
.pp-faixa { background: linear-gradient(90deg, #FFDF00, #FFF6A8, #FFDF00, #FFF6A8); background-size: 200% 100%; animation: pp-giro 3s linear infinite }
.pp-aba { transition: background .25s ease, color .25s ease, transform .15s ease }
.pp-aba:hover { transform: translateY(-1px) }
.pp-tempo { transition: transform .2s ease }
.pp-tempo:hover { transform: translateY(-3px) }
.pp-progresso { transform-origin: left; animation: pp-barra ${INTERVALO_TROCA_MS}ms linear both }
@media (prefers-reduced-motion: reduce) {
  .pp-fundo, .pp-caixa, .pp-trofeu, .pp-brilho, .pp-confete, .pp-conteudo, .pp-cta, .pp-faixa, .pp-progresso { animation: none !important }
  .pp-confete { display: none }
}
`;

// Confetes fixos (sem sorteio na hora de desenhar): posição, atraso, duração e cor de cada pecinha.
const CONFETES = Array.from({ length: 22 }, (_, i) => ({
  esquerda: (i * 37) % 100,
  atraso: ((i * 53) % 40) / 10,
  duracao: 4 + ((i * 29) % 30) / 10,
  cor: ["#FFDF00", "#009B3A", "#FFFFFF", "#4DA3FF"][i % 4],
  tamanho: 6 + (i % 3) * 3,
  redondo: i % 3 === 0,
}));

export function PremiosPopup({ esperaMs = 2000 }: { esperaMs?: number }) {
  const [aberto, setAberto] = useState(false);
  const [indice, setIndice] = useState(0);
  const [automatico, setAutomatico] = useState(true);
  const [agora, setAgora] = useState(() => Date.now());
  const botaoFecharRef = useRef<HTMLButtonElement>(null);

  // Só entram os prêmios com inscrição aberta; se nenhum estiver aberto, o pop-up nem aparece.
  const abertos = PREMIOS.filter((p) => p.encerramento.getTime() > agora);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setAgora(Date.now());
      setAberto(true);
    }, esperaMs);
    return () => window.clearTimeout(t);
  }, [esperaMs]);

  // Relógio da contagem regressiva.
  useEffect(() => {
    if (!aberto) return;
    const t = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [aberto]);

  // Troca sozinho de prêmio até a pessoa interagir.
  useEffect(() => {
    if (!aberto || !automatico || abertos.length < 2) return;
    const t = window.setTimeout(() => setIndice((i) => (i + 1) % abertos.length), INTERVALO_TROCA_MS);
    return () => window.clearTimeout(t);
  }, [aberto, automatico, indice, abertos.length]);

  // Esc fecha, a página de trás não rola e o foco vai para o botão de fechar.
  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", aoTeclar);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    botaoFecharRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = overflowAnterior;
    };
  }, [aberto]);

  if (!aberto || abertos.length === 0) return null;
  const premio = abertos[Math.min(indice, abertos.length - 1)];
  const tempo = restante(premio.encerramento, agora);
  const unidades: Array<[number, string]> = [
    [tempo.dias, "dias"],
    [tempo.horas, "horas"],
    [tempo.minutos, "min"],
    [tempo.segundos, "seg"],
  ];
  const fechar = () => setAberto(false);

  return (
    <div
      className="pp-fundo"
      onClick={fechar}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,12,48,0.74)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", overflowY: "auto" }}
    >
      <style>{CSS}</style>
      <div
        className="pp-caixa"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-titulo"
        onClick={(ev) => ev.stopPropagation()}
        style={{ position: "relative", width: "100%", maxWidth: "540px", maxHeight: "calc(100vh - 32px)", overflowY: "auto", overflowX: "hidden", borderRadius: "20px", background: "white", boxShadow: "0 30px 80px rgba(0,0,0,0.5)" }}
      >
        {/* Topo: troféu, brilhos e confetes */}
        <div style={{ position: "relative", overflow: "hidden", background: "radial-gradient(circle at 50% 0%, #1B4FB8 0%, #002776 55%, #001A52 100%)", padding: "30px 24px 22px", textAlign: "center", color: "white" }}>
          <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {CONFETES.map((c, i) => (
              <span
                key={i}
                className="pp-confete"
                style={{ position: "absolute", top: 0, left: `${c.esquerda}%`, width: `${c.tamanho}px`, height: `${c.redondo ? c.tamanho : c.tamanho * 1.8}px`, borderRadius: c.redondo ? "50%" : "2px", background: c.cor, animationDelay: `${c.atraso}s`, animationDuration: `${c.duracao}s` }}
              />
            ))}
            {[["14%", "22%", "0s"], ["82%", "16%", ".6s"], ["24%", "70%", "1.2s"], ["76%", "64%", ".3s"]].map(([esq, topo, atraso]) => (
              <span key={esq + topo} className="pp-brilho" style={{ position: "absolute", left: esq, top: topo, fontSize: "22px", color: "#FFDF00", animationDelay: atraso }}>✦</span>
            ))}
          </div>

          <button
            ref={botaoFecharRef}
            type="button"
            onClick={fechar}
            aria-label="Fechar"
            style={{ position: "absolute", top: "10px", right: "10px", width: "36px", height: "36px", borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.16)", color: "white", fontSize: "20px", lineHeight: 1, cursor: "pointer", zIndex: 2 }}
          >
            ×
          </button>

          <div className="pp-trofeu" aria-hidden="true" style={{ position: "relative", fontSize: "64px", lineHeight: 1 }}>🏆</div>
          <div style={{ position: "relative", marginTop: "10px", display: "inline-block", fontSize: "12px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: "#001A52", padding: "5px 14px", borderRadius: "999px" }} className="pp-faixa">
            Inscrições abertas
          </div>
          <div style={{ position: "relative", marginTop: "10px", fontSize: "13px", opacity: 0.9 }}>Participe e leve a sua obra mais longe</div>
        </div>

        <div style={{ padding: "18px 22px 22px" }}>
          {/* Abas dos prêmios */}
          {abertos.length > 1 && (
            <div role="tablist" aria-label="Escolha o prêmio" style={{ position: "relative", display: "flex", gap: "6px", background: "#F0F2F7", borderRadius: "999px", padding: "5px", marginBottom: "16px" }}>
              {abertos.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={i === indice}
                  className="pp-aba"
                  onClick={() => {
                    setIndice(i);
                    setAutomatico(false);
                  }}
                  style={{ flex: 1, minHeight: "40px", padding: "0 10px", borderRadius: "999px", border: "none", fontSize: "13px", fontWeight: 700, cursor: "pointer", background: i === indice ? "#002776" : "transparent", color: i === indice ? "white" : "#002776" }}
                >
                  {p.aba}
                </button>
              ))}
            </div>
          )}
          {automatico && abertos.length > 1 && (
            <div aria-hidden="true" style={{ height: "3px", background: "#E4E8F1", borderRadius: "2px", margin: "-8px 6px 14px", overflow: "hidden" }}>
              <div key={indice} className="pp-progresso" style={{ height: "100%", background: "#009B3A" }} />
            </div>
          )}

          {/* Conteúdo do prêmio (recomeça a animação a cada troca) */}
          <div key={premio.id} className="pp-conteudo" role="tabpanel">
            <h2 id="pp-titulo" style={{ margin: "0 0 8px", fontSize: "21px", lineHeight: 1.25, color: "#002776", fontWeight: 800 }}>{premio.titulo}</h2>
            <p style={{ margin: "0 0 14px", fontSize: "14px", lineHeight: 1.55, color: "#444" }}>{premio.chamada}</p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" }}>
              {premio.fatos.map(([rotulo, valor]) => (
                <div key={rotulo} style={{ flex: "1 1 190px", background: "#F6F8FC", border: "1px solid #E1E6F0", borderRadius: "10px", padding: "8px 12px" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#6B7690" }}>{rotulo}</div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "#002776" }}>{valor}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: "12px", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#B3261E", marginBottom: "8px", textAlign: "center" }}>
              As inscrições terminam em {premio.encerramento.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "18px" }} aria-label="Tempo restante para se inscrever">
              {unidades.map(([n, nome]) => (
                <div key={nome} className="pp-tempo" style={{ background: "linear-gradient(180deg, #002776, #001A52)", borderRadius: "12px", padding: "10px 4px", textAlign: "center", color: "white" }}>
                  <div style={{ fontSize: "26px", fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums", color: "#FFDF00" }}>{String(n).padStart(2, "0")}</div>
                  <div style={{ fontSize: "11px", marginTop: "4px", opacity: 0.85 }}>{nome}</div>
                </div>
              ))}
            </div>

            <Link
              href={premio.href}
              onClick={fechar}
              className="pp-cta"
              style={{ display: "block", textAlign: "center", background: "#009B3A", color: "white", padding: "15px 20px", borderRadius: "12px", fontSize: "16px", fontWeight: 800, textDecoration: "none" }}
            >
              Quero me inscrever →
            </Link>
          </div>

          <button type="button" onClick={fechar} style={{ display: "block", margin: "12px auto 0", background: "none", border: "none", color: "#6B7690", fontSize: "13px", cursor: "pointer", textDecoration: "underline" }}>
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}

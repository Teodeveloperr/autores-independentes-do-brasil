"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removerEscolhaBienalNacional, salvarEscolhaBienalNacional } from "@/app/painel/bienalActions";
import {
  BIENAIS_NACIONAL,
  CONFIG_BIENAL,
  BIENAIS_MAX_NACIONAL,
  BIENAIS_MAX_PREMIUM_PLUS_NACIONAL,
  ehEditoraPremiumPlano,
  DIAS_ANTES_PARA_TROCAR,
  HORAS_PREMIUM_PLUS_NACIONAL,
  ehPremiumPlusNacionalPlano,
  horasDoSlot,
  horasEscolhidas,
  bienalAbertaParaTroca,
  bienalDentroDoPlano,
  blocosExigidos,
  chaveOcupacao,
  chaveSlot,
  ordenarSlots,
  prazoTrocaBienal,
  resumoDireito,
  rotuloSlot,
  validarEscolhaNacional,
  type BienalNacionalId,
  type SlotNacional,
} from "@/lib/bienalNacional";
import { ESPACOS_MAX_EDITORA_PREMIUM, LIVROS_MAX_EDITORA_PREMIUM } from "@/lib/plans";
import type { DadosBienalNacionalPainel } from "./types";

const DIAS_AVISO = DIAS_ANTES_PARA_TROCAR;

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "22px" };

function dataExibida(iso: string): string {
  return iso.split("-").reverse().join("/");
}

function rotuloDia(dia: string): { semana: string; data: string } {
  const [, mes, d] = dia.split("-");
  const semana = new Date(`${dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return { semana, data: `${d}/${mes}` };
}

const chip = (ativo: boolean, desabilitado: boolean): React.CSSProperties => ({
  background: ativo ? "#009B3A" : desabilitado ? "#F0F0F0" : "white",
  color: ativo ? "white" : desabilitado ? "#AAA" : "#262626",
  border: ativo ? "1px solid #009B3A" : "1px solid #DDD",
  padding: "8px 12px",
  borderRadius: "6px",
  fontSize: "13px",
  fontWeight: 600,
  cursor: desabilitado ? "not-allowed" : "pointer",
  textAlign: "left",
});

function SeletorHorarios({
  bienal,
  exigidos,
  premiumPlus,
  textoContagem,
  ocupacao,
  escolha,
  onToggle,
}: {
  bienal: BienalNacionalId;
  exigidos: number;
  /** Premium+ Nacional: sem número fixo de blocos por bienal (as 16h se distribuem livremente). */
  premiumPlus?: boolean;
  /** Se informado, substitui o texto de contagem (Editora Premium: "2 de até 4 espaços"). */
  textoContagem?: string;
  ocupacao: Record<string, number>;
  escolha: SlotNacional[];
  onToggle: (s: SlotNacional) => void;
}) {
  const c = CONFIG_BIENAL[bienal];
  const [diaAtivo, setDiaAtivo] = useState<string>(c.dias[0]);
  const doBienal = escolha.filter((s) => s.bienal === bienal);
  const horas = c.horasDoDia(diaAtivo);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <div style={{ fontSize: "13px", color: textoContagem ? (doBienal.length > 0 ? "#009B3A" : "#666") : premiumPlus ? (doBienal.length > 0 ? "#009B3A" : "#666") : doBienal.length === exigidos ? "#009B3A" : "#666" }}>
        {textoContagem
          ? textoContagem
          : premiumPlus
          ? `${horasEscolhidas(doBienal)}h escolhidas nesta bienal`
          : `${doBienal.length} de ${exigidos} ${doBienal.length === exigidos ? "escolhidos ✓" : "escolhidos"}`}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
        {c.dias.map((dia) => {
          const { semana, data } = rotuloDia(dia);
          const qtd = doBienal.filter((s) => s.dia === dia).length;
          return (
            <button
              key={dia}
              type="button"
              onClick={() => setDiaAtivo(dia)}
              style={{ ...chip(dia === diaAtivo, false), textAlign: "center", border: dia === diaAtivo ? "1px solid #002776" : "1px solid #DDD", background: dia === diaAtivo ? "#002776" : "white", color: dia === diaAtivo ? "white" : "#262626" }}
            >
              <span style={{ textTransform: "capitalize" }}>{semana}</span> {data}
              {qtd > 0 && <span style={{ marginLeft: "6px" }}>●</span>}
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
        {horas.map((hora) => {
          const slot: SlotNacional = { bienal, dia: diaAtivo, horaInicio: hora };
          const marcado = escolha.some((s) => chaveSlot(s) === chaveSlot(slot));
          const vagas = c.capacidade - (ocupacao[chaveOcupacao(bienal, diaAtivo, hora)] ?? 0);
          const lotado = vagas <= 0 && !marcado;
          const rotulo =
            c.duracaoHoras === null ? "Dia de presença" : `${String(hora).padStart(2, "0")}h às ${String(hora + c.duracaoHoras).padStart(2, "0")}h`;
          return (
            <button key={hora} type="button" disabled={lotado} onClick={() => onToggle(slot)} style={chip(marcado, lotado)}>
              {rotulo}
              <div style={{ fontSize: "11px", fontWeight: 500, opacity: 0.85 }}>{lotado ? "lotado" : `${vagas} ${vagas === 1 ? "vaga" : "vagas"}`}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function BienalNacionalView({ dados }: { dados: DadosBienalNacionalPainel }) {
  const router = useRouter();
  const [pendente, iniciarTransicao] = useTransition();
  const [escolha, setEscolha] = useState<SlotNacional[]>(dados.reservas);
  const [escolhidas, setEscolhidas] = useState<BienalNacionalId[]>(() => BIENAIS_NACIONAL.filter((b) => dados.reservas.some((r) => r.bienal === b)));
  const [erro, setErro] = useState("");
  const [salvou, setSalvou] = useState(false);

  const premiumPlus = ehPremiumPlusNacionalPlano(dados.plano);
  const editora = ehEditoraPremiumPlano(dados.plano);
  const maxBienais = editora ? 1 : premiumPlus ? BIENAIS_MAX_PREMIUM_PLUS_NACIONAL : BIENAIS_MAX_NACIONAL;
  const horasUsadas = horasEscolhidas(escolha);
  const gravadas = ordenarSlots(dados.reservas);
  const mudou = ordenarSlots(escolha).map(chaveSlot).join(",") !== gravadas.map(chaveSlot).join(",");
  // Bienal marcada que ainda não tem todos os horários: avisa qual falta, antes da conferência geral.
  const faltando = escolhidas.find((b) => {
    if (dados.reservas.some((r) => r.bienal === b) && !bienalAbertaParaTroca(b)) return false;
    const qtd = escolha.filter((s) => s.bienal === b).length;
    return premiumPlus || editora ? qtd === 0 : qtd < blocosExigidos(b, escolhidas.length);
  });
  const erroRegra =
    escolha.length === 0 && escolhidas.length === 0
      ? "Escolha a bienal e o horário."
      : faltando
        ? `Falta escolher o horário da ${CONFIG_BIENAL[faltando].nome}.`
        : validarEscolhaNacional(escolha, { validoAte: dados.validoAte, existentes: dados.reservas, plano: dados.plano });

  function limparAvisos() {
    setErro("");
    setSalvou(false);
  }

  // Ao mudar o número de bienais, cada uma passa a pedir outra quantidade de blocos (ex.: Rio, 2 blocos sozinho e 1 com outra).
  function ajustar(novas: BienalNacionalId[], atual: SlotNacional[]): SlotNacional[] {
    // Premium+ Nacional: as 16h se distribuem livremente, então só tira o que era de bienais desmarcadas.
    if (premiumPlus || editora) return atual.filter((s) => novas.includes(s.bienal));
    return atual.filter((s) => novas.includes(s.bienal)).filter((s, _i, todos) => {
      const doMesmo = todos.filter((t) => t.bienal === s.bienal);
      return doMesmo.indexOf(s) < blocosExigidos(s.bienal, novas.length);
    });
  }

  function alternarBienal(b: BienalNacionalId) {
    limparAvisos();
    if (escolhidas.includes(b)) {
      const novas = escolhidas.filter((x) => x !== b);
      setEscolhidas(novas);
      setEscolha(ajustar(novas, escolha));
      return;
    }
    if (escolhidas.length >= maxBienais) return setErro(editora ? "O plano dá direito a 1 bienal. Desmarque a bienal atual para escolher outra." : `O plano dá direito a até ${maxBienais} bienais. Desmarque uma para escolher outra.`);
    const novas = [...escolhidas, b];
    setEscolhidas(novas);
    setEscolha(ajustar(novas, escolha));
  }

  function alternarSlot(s: SlotNacional) {
    limparAvisos();
    if (escolha.some((x) => chaveSlot(x) === chaveSlot(s))) return setEscolha(escolha.filter((x) => chaveSlot(x) !== chaveSlot(s)));
    if (editora) {
      if (escolha.length >= ESPACOS_MAX_EDITORA_PREMIUM) return setErro(`Você já escolheu os ${ESPACOS_MAX_EDITORA_PREMIUM} espaços do plano. Desmarque um para trocar.`);
      return setEscolha([...escolha, s]);
    }
    if (premiumPlus) {
      if (horasUsadas + horasDoSlot(s.bienal) > HORAS_PREMIUM_PLUS_NACIONAL) {
        return setErro(`Você já usou as ${HORAS_PREMIUM_PLUS_NACIONAL} horas do plano. Desmarque um horário para trocar.`);
      }
      return setEscolha([...escolha, s]);
    }
    const exigidos = blocosExigidos(s.bienal, escolhidas.length);
    const doBienal = escolha.filter((x) => x.bienal === s.bienal);
    if (doBienal.length >= exigidos) {
      // Quando só cabe um, a nova escolha troca a anterior; quando cabem dois, avisa.
      if (exigidos === 1) return setEscolha([...escolha.filter((x) => x.bienal !== s.bienal), s]);
      return setErro("Você já escolheu os horários dessa bienal. Desmarque um deles para trocar.");
    }
    setEscolha([...escolha, s]);
  }

  function salvar() {
    limparAvisos();
    iniciarTransicao(async () => {
      const r = await salvarEscolhaBienalNacional(escolha);
      if (r.error) return setErro(r.error);
      setSalvou(true);
      router.refresh();
    });
  }

  function liberar() {
    limparAvisos();
    iniciarTransicao(async () => {
      const r = await removerEscolhaBienalNacional();
      if (r.error) return setErro(r.error);
      setEscolha([]);
      setEscolhidas([]);
      router.refresh();
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "860px" }}>
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "4px" }}>Minhas bienais</h2>
        <p style={{ fontSize: "13px", color: "#666", lineHeight: 1.6 }}>
          {editora ? (
            <>
              Seu plano <strong>Editora Premium</strong> inclui a participação em <strong>1 bienal à sua escolha</strong>, com <strong>até {ESPACOS_MAX_EDITORA_PREMIUM} espaços de até 2 horas</strong>, e você
              pode levar até <strong>{LIVROS_MAX_EDITORA_PREMIUM} livros</strong>. Cada horário comporta até 4 participantes. Nas bienais de Rio e Pernambuco cada espaço é um bloco de 2h; em Sergipe, um
              bloco de 4h; no Ceará, um dia de presença.
            </>
          ) : premiumPlus ? (
            <>
              Seu plano <strong>Autor Premium+ Nacional</strong> inclui <strong>{HORAS_PREMIUM_PLUS_NACIONAL} horas de participação</strong> em até{" "}
              <strong>4 bienais</strong> do coletivo, sempre em blocos de 4 horas por bienal: você pode ficar 4h em cada uma das 4 bienais ou juntar mais horas em
              menos bienais. Cada horário comporta até 4 autores.
            </>
          ) : (
            <>
              Seu plano <strong>Autor Premium Nacional</strong> inclui a participação em bienais do coletivo. Você escolhe{" "}
              <strong>uma bienal, com 4 horas de participação</strong>, ou <strong>duas bienais, com 2 horas em cada uma</strong>. Cada horário comporta até 4 autores.
            </>
          )}
        </p>
      </div>

      <div style={card}>
        <div style={{ fontWeight: 700, color: "#002776", marginBottom: "10px" }}>Sua participação</div>
        {gravadas.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {BIENAIS_NACIONAL.filter((b) => gravadas.some((g) => g.bienal === b)).map((b) => (
              <div key={b} style={{ background: "#E3F4EA", color: "#0a6130", padding: "12px 16px", borderRadius: "8px", fontSize: "14px" }}>
                <div style={{ fontWeight: 700 }}>✅ {CONFIG_BIENAL[b].nome}</div>
                {gravadas.filter((g) => g.bienal === b).map((g) => (
                  <div key={chaveSlot(g)} style={{ fontWeight: 600 }}>{rotuloSlot(g)}</div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ background: "#FFF6CC", color: "#6b5400", padding: "12px 16px", borderRadius: "8px", fontSize: "14px" }}>
            Você ainda não escolheu. Escolha abaixo a bienal, o dia e o horário para garantir a sua vaga.
          </div>
        )}
        <p style={{ fontSize: "12px", color: "#666", marginTop: "10px", lineHeight: 1.6 }}>
          Você escolhe e troca sozinho até {DIAS_AVISO} dias antes de cada bienal, enquanto houver vaga. Depois disso, fale com a administração. A participação
          depende da programação e das regras de cada bienal e vale enquanto o plano estiver ativo
          {dados.validoAte ? ` (até ${dataExibida(dados.validoAte)})` : ""}.
        </p>
      </div>

      <div style={card}>
        <div style={{ fontWeight: 700, color: "#002776", marginBottom: "4px" }}>1. {editora ? "Escolha a bienal (uma)" : premiumPlus ? "Escolha as bienais (até quatro)" : "Escolha a bienal (uma ou duas)"}</div>
        <p style={{ fontSize: "12px", color: "#666", marginBottom: "12px" }}>
          {editora ? "Marque a bienal em que a editora vai participar." : premiumPlus ? `${horasUsadas}h de ${HORAS_PREMIUM_PLUS_NACIONAL}h escolhidas. Em cada bienal, escolha de 4 em 4 horas.` : escolhidas.length === 0 ? "Marque a bienal em que quer participar." : escolhidas.length === 1 ? "Com uma bienal você participa por 4 horas. Marque outra se preferir 2 horas em cada." : "Com duas bienais você participa por 2 horas em cada."}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "10px" }}>
          {BIENAIS_NACIONAL.map((b) => {
            const c = CONFIG_BIENAL[b];
            const marcada = escolhidas.includes(b);
            const temReserva = dados.reservas.some((r) => r.bienal === b);
            const travada = temReserva && !bienalAbertaParaTroca(b);
            const fechada = !bienalAbertaParaTroca(b);
            const foraDoPlano = !bienalDentroDoPlano(b, dados.validoAte);
            const indisponivel = !marcada && (fechada || foraDoPlano);
            return (
              <button
                key={b}
                type="button"
                onClick={() => !travada && !indisponivel && alternarBienal(b)}
                disabled={pendente || travada || indisponivel}
                aria-pressed={marcada}
                style={{ textAlign: "left", background: marcada ? "#F1F8F4" : indisponivel ? "#F6F6F6" : "white", border: marcada ? "2px solid #009B3A" : "1px solid #DDD", borderRadius: "8px", padding: "12px 14px", opacity: indisponivel ? 0.6 : 1, cursor: travada || indisponivel ? "not-allowed" : "pointer" }}
              >
                <div style={{ fontWeight: 700, color: "#002776", fontSize: "14px" }}>{marcada ? "✅ " : ""}{c.nome}</div>
                <div style={{ fontSize: "12px", color: "#666", marginTop: "2px" }}>
                  {dataExibida(c.dias[0])} a {dataExibida(c.dias[c.dias.length - 1])}
                </div>
                {travada && <div style={{ fontSize: "11px", color: "#8A6116", marginTop: "4px" }}>Prazo de troca encerrado. Fale com a administração.</div>}
                {!travada && indisponivel && fechada && <div style={{ fontSize: "11px", color: "#8A6116", marginTop: "4px" }}>Prazo de escolha encerrado ({dataExibida(prazoTrocaBienal(b))}).</div>}
                {!travada && indisponivel && !fechada && foraDoPlano && <div style={{ fontSize: "11px", color: "#8A6116", marginTop: "4px" }}>Acontece depois do vencimento do seu plano.</div>}
              </button>
            );
          })}
        </div>
      </div>

      {escolhidas.length > 0 && (
        <div style={card}>
          <div style={{ fontWeight: 700, color: "#002776", marginBottom: "12px" }}>2. Escolha o dia e o horário</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            {escolhidas.map((b) => {
              const travada = dados.reservas.some((r) => r.bienal === b) && !bienalAbertaParaTroca(b);
              return (
                <div key={b} style={{ border: "1px solid #E0E0E0", borderRadius: "8px", padding: "16px" }}>
                  <div style={{ fontWeight: 700, color: "#002776" }}>{CONFIG_BIENAL[b].nome}</div>
                  <div style={{ fontSize: "13px", color: "#666", marginBottom: "10px" }}>{editora ? `Escolha até ${ESPACOS_MAX_EDITORA_PREMIUM} espaços (cada um: ${CONFIG_BIENAL[b].duracaoHoras === null ? "1 dia de presença" : CONFIG_BIENAL[b].duracaoHoras + " horas"}), no mesmo dia ou em dias diferentes.` : premiumPlus ? (CONFIG_BIENAL[b].blocos.uma === 1 ? "Cada escolha vale 4 horas (" + CONFIG_BIENAL[b].unidade + ")." : "Escolha blocos de 2h, de dois em dois (cada par vale 4 horas), seguidos ou separados.") : resumoDireito(b, escolhidas.length)}</div>
                  {travada ? (
                    <div style={{ fontSize: "13px", color: "#8A6116" }}>O prazo de troca dessa bienal já passou. Fale com a administração para mudar.</div>
                  ) : (
                    <SeletorHorarios bienal={b} premiumPlus={premiumPlus} textoContagem={editora ? `${escolha.filter((s) => s.bienal === b).length} de até ${ESPACOS_MAX_EDITORA_PREMIUM} espaços escolhidos` : undefined} exigidos={blocosExigidos(b, escolhidas.length)} ocupacao={dados.ocupacao[b]} escolha={escolha} onToggle={alternarSlot} />
                  )}
                </div>
              );
            })}
          </div>
          {erro && <div role="alert" style={{ fontSize: "13px", color: "#C0392B", marginTop: "12px" }}>{erro}</div>}
          {!erro && mudou && erroRegra && <div style={{ fontSize: "12px", color: "#8A6116", marginTop: "12px" }}>{erroRegra}</div>}
          {salvou && <div style={{ fontSize: "13px", color: "#0a6130", marginTop: "12px" }}>Participação salva.</div>}
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "14px" }}>
            <button
              type="button"
              onClick={salvar}
              disabled={pendente || !mudou || erroRegra !== null}
              style={{ background: "#009B3A", color: "white", padding: "10px 20px", fontWeight: 700, borderRadius: "6px", fontSize: "13px", opacity: pendente || !mudou || erroRegra !== null ? 0.6 : 1 }}
            >
              {pendente ? "Salvando..." : gravadas.length > 0 ? "Salvar alterações" : "Confirmar participação"}
            </button>
            {gravadas.length > 0 && (
              <button type="button" onClick={liberar} disabled={pendente} style={{ background: "white", border: "1px solid #DDD", color: "#C0392B", padding: "10px 20px", fontWeight: 600, borderRadius: "6px", fontSize: "13px" }}>
                Liberar minhas vagas
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

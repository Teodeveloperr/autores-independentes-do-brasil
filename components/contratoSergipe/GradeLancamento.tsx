"use client";

import { useState } from "react";
import {
  CAPACIDADE_PERIODO,
  DIAS_BIENAL,
  DURACAO_PERIODO_HORAS,
  PACOTES,
  chaveHorario,
  horasInicioDoPacote,
  periodosOcupados,
  type HorarioEscolhido,
  type PacoteContrato,
} from "@/lib/contratoSergipe/config";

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

/**
 * Grade de escolha do horário do lançamento: blocos de 4h a partir das 9h. Single e Lançamento escolhem 1 bloco.
 */
export default function GradeLancamento({
  pacote,
  ocupacao,
  selecionado,
  onChange,
}: {
  pacote: PacoteContrato;
  ocupacao: Record<string, number>;
  selecionado: HorarioEscolhido | null;
  onChange: (horario: HorarioEscolhido | null) => void;
}) {
  const [diaAtivo, setDiaAtivo] = useState<string>(DIAS_BIENAL[0]);
  const direitos = PACOTES[pacote];
  const horasDoDia = DURACAO_PERIODO_HORAS * direitos.periodosLancamento;

  /** Vagas restantes no início escolhido: a menor entre os períodos que o pacote ocupa. */
  function vagasNoInicio(dia: string, horaInicio: number): number {
    return Math.min(...periodosOcupados(pacote, horaInicio).map((h) => CAPACIDADE_PERIODO - (ocupacao[chaveHorario({ dia, horaInicio: h })] ?? 0)));
  }

  return (
    <div style={{ border: "1px solid #E0E0E0", borderRadius: "8px", padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <div>
        <div style={{ fontWeight: 700, color: "#002776" }}>
          Lançamento: escolha o dia e o horário ({horasDoDia} {horasDoDia === 1 ? "hora" : "horas"})
        </div>
        <div style={{ fontSize: "13px", color: selecionado ? "#009B3A" : "#666" }}>{selecionado ? "Horário escolhido ✓" : "Nenhum horário escolhido"}</div>
      </div>

      <div role="tablist" aria-label="Dias da Bienal" style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
        {DIAS_BIENAL.map((dia) => {
          const { semana, data } = rotuloDia(dia);
          const escolhidoNoDia = selecionado?.dia === dia;
          return (
            <button
              key={dia}
              type="button"
              role="tab"
              aria-selected={dia === diaAtivo}
              onClick={() => setDiaAtivo(dia)}
              style={{
                background: dia === diaAtivo ? "#002776" : "white",
                color: dia === diaAtivo ? "white" : "#262626",
                border: dia === diaAtivo ? "1px solid #002776" : "1px solid #DDD",
                padding: "6px 10px",
                borderRadius: "6px",
                fontSize: "12px",
                fontWeight: 600,
                textTransform: "capitalize",
              }}
            >
              {semana} {data}
              {escolhidoNoDia && <span style={{ marginLeft: "6px", color: dia === diaAtivo ? "#FFDF00" : "#009B3A" }}>●</span>}
            </button>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "8px" }}>
        {horasInicioDoPacote(pacote).map((hora) => {
          const marcado = selecionado?.dia === diaAtivo && selecionado.horaInicio === hora;
          const vagas = vagasNoInicio(diaAtivo, hora);
          const lotado = vagas <= 0 && !marcado;
          return (
            <button
              key={hora}
              type="button"
              disabled={lotado}
              aria-pressed={marcado}
              onClick={() => onChange(marcado ? null : { dia: diaAtivo, horaInicio: hora })}
              style={chip(marcado, lotado)}
            >
              <div>
                {String(hora).padStart(2, "0")}h às {String(hora + horasDoDia).padStart(2, "0")}h
              </div>
              <div style={{ fontSize: "11px", fontWeight: 400, opacity: 0.85 }}>{marcado ? "Escolhido" : lotado ? "Lotado" : `${vagas} ${vagas === 1 ? "vaga" : "vagas"}`}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

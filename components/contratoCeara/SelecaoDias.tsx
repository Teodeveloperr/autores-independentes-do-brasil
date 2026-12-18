"use client";

import { CAPACIDADE_DIA, DIAS_BIENAL, HORA_DIA_INTEIRO, chaveHorario, type HorarioEscolhido } from "@/lib/contratoCeara/config";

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

const caixa: React.CSSProperties = { border: "1px solid #E0E0E0", borderRadius: "8px", padding: "16px", display: "flex", flexDirection: "column", gap: "12px" };

/**
 * Pacotes Standard e Single: escolha dos dias de presença (3 dias no Standard, 1 dia no Single). Até 4 autores por dia.
 */
export default function SelecaoDias({
  quantidade,
  ocupacao,
  selecionados,
  onChange,
}: {
  quantidade: number;
  ocupacao: Record<string, number>;
  selecionados: HorarioEscolhido[];
  onChange: (dias: HorarioEscolhido[]) => void;
}) {
  const escolhidos = new Set(selecionados.map((h) => h.dia));
  const completo = escolhidos.size === quantidade;

  function alternar(dia: string) {
    if (escolhidos.has(dia)) {
      onChange(selecionados.filter((h) => h.dia !== dia));
    } else if (escolhidos.size < quantidade) {
      onChange([...selecionados, { dia, horaInicio: HORA_DIA_INTEIRO }].sort((a, b) => a.dia.localeCompare(b.dia)));
    }
  }

  return (
    <div style={caixa}>
      <div>
        <div style={{ fontWeight: 700, color: "#002776" }}>
          Escolha {quantidade === 1 ? "o dia" : `os ${quantidade} dias`} da sua presença
        </div>
        <div style={{ fontSize: "13px", color: completo ? "#009B3A" : "#666" }}>
          {completo ? "Dias escolhidos ✓" : `${escolhidos.size} de ${quantidade} dias escolhidos`}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: "8px" }}>
        {DIAS_BIENAL.map((dia) => {
          const { semana, data } = rotuloDia(dia);
          const marcado = escolhidos.has(dia);
          const vagas = CAPACIDADE_DIA - (ocupacao[chaveHorario({ dia, horaInicio: HORA_DIA_INTEIRO })] ?? 0);
          const lotado = vagas <= 0 && !marcado;
          const bloqueado = lotado || (!marcado && completo);
          return (
            <button key={dia} type="button" disabled={bloqueado} aria-pressed={marcado} onClick={() => alternar(dia)} style={{ ...chip(marcado, bloqueado), textTransform: "capitalize" }}>
              <div>{semana}</div>
              <div style={{ fontSize: "12px", fontWeight: 400, opacity: 0.9 }}>{data}</div>
              <div style={{ fontSize: "11px", fontWeight: 400, opacity: 0.85, textTransform: "none" }}>{marcado ? "Escolhido" : lotado ? "Lotado" : `${vagas} ${vagas === 1 ? "vaga" : "vagas"}`}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

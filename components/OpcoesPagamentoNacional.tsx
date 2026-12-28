"use client";

import { brl } from "@/lib/format";
import { PARCELAS_MAX_PLANO_UNICO, PLANOS_PAGOS, type MetodoPagamentoPlano } from "@/lib/plans";
import { Opcao } from "./OpcoesPagamentoPremiumPlus";

// Forma de pagamento do Autor Premium Nacional: valor único por 12 meses, Pix à vista ou cartão em até 6x.
// Não há renovação automática. Usada na página de planos e no cadastro.

const TOTAL_CENTAVOS = PLANOS_PAGOS.premiumNacional.valorUnicoCentavos ?? 0;
const PARCELAS_MAX = PARCELAS_MAX_PLANO_UNICO.premiumNacional ?? 6;
const OPCOES_PARCELAS = Array.from({ length: PARCELAS_MAX }, (_, i) => i + 1);

type Props = {
  metodo: MetodoPagamentoPlano | null;
  onEscolher: (m: MetodoPagamentoPlano) => void;
  parcelas: number;
  onParcelas: (n: number) => void;
  desabilitado?: boolean;
};

export default function OpcoesPagamentoNacional({ metodo, onEscolher, parcelas, onParcelas, desabilitado }: Props) {
  const parcelasEscolhidas = Math.min(Math.max(parcelas, 1), PARCELAS_MAX);

  return (
    <div style={{ marginBottom: "14px" }}>
      <div style={{ fontSize: "13px", fontWeight: 700, color: "#262626", marginBottom: "8px" }}>Escolha como quer pagar:</div>
      <div role="radiogroup" aria-label="Forma de pagamento" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <Opcao
          selecionada={metodo === "pix"}
          onClick={() => onEscolher("pix")}
          desabilitado={desabilitado}
          titulo="Pix à vista"
          preco={brl(TOTAL_CENTAVOS)}
          linhaPreco="por 12 meses"
          detalhe="Pagamento único, sem renovação automática. O plano é liberado assim que o Pix for confirmado."
        />
        <Opcao
          selecionada={metodo === "parcelado"}
          onClick={() => onEscolher("parcelado")}
          desabilitado={desabilitado}
          titulo={`Cartão em até ${PARCELAS_MAX}x`}
          preco={`${parcelasEscolhidas}x de ${brl(Math.round(TOTAL_CENTAVOS / parcelasEscolhidas))}`}
          linhaPreco={`total ${brl(TOTAL_CENTAVOS)}`}
          detalhe="Sem juros. Não renova sozinho: quando os 12 meses acabarem, você renova se quiser."
        >
          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 }}>
            Em quantas parcelas?
            <select
              value={parcelasEscolhidas}
              onChange={(e) => onParcelas(Number(e.target.value))}
              disabled={desabilitado}
              style={{ flex: 1, padding: "8px 10px", border: "1px solid #CCC", borderRadius: "4px", fontSize: "13px", fontWeight: 600 }}
            >
              {OPCOES_PARCELAS.map((n) => (
                <option key={n} value={n}>
                  {n}x de {brl(Math.round(TOTAL_CENTAVOS / n))}
                </option>
              ))}
            </select>
          </label>
        </Opcao>
      </div>
    </div>
  );
}

/** Texto do botão de confirmar, conforme a forma escolhida. */
export function rotuloConfirmarNacional(metodo: MetodoPagamentoPlano | null, parcelas: number): string {
  if (!metodo) return "Escolha uma forma de pagamento";
  if (metodo === "pix") return `Pagar ${brl(TOTAL_CENTAVOS)} com Pix`;
  return parcelas === 1 ? `Pagar ${brl(TOTAL_CENTAVOS)} no cartão` : `Parcelar ${parcelas}x de ${brl(Math.round(TOTAL_CENTAVOS / parcelas))}`;
}

"use client";

import { brlMilhar as brl } from "@/lib/format";
import {
  DESCONTO_PLANO_UNICO_ATE_PARCELAS,
  DESCONTO_PLANO_UNICO_PERCENTUAL,
  PARCELAS_MAX_PLANO_UNICO,
  PLANOS_PAGOS,
  planoUnicoTemDesconto,
  valorPlanoUnicoCentavos,
  type MetodoPagamentoPlano,
  type PlanoPagoSlug,
} from "@/lib/plans";
import { Opcao } from "./OpcoesPagamentoPremiumPlus";

// Forma de pagamento dos planos "Nacional" (valor único por 12 meses): Pix à vista ou cartão em até 12x.
// 10% de desconto no Pix e no cartão em até 6x. Não há renovação automática. Usada na página de planos e no cadastro.

type Props = {
  slug: PlanoPagoSlug;
  metodo: MetodoPagamentoPlano | null;
  onEscolher: (m: MetodoPagamentoPlano) => void;
  parcelas: number;
  onParcelas: (n: number) => void;
  desabilitado?: boolean;
};

export default function OpcoesPagamentoNacional({ slug, metodo, onEscolher, parcelas, onParcelas, desabilitado }: Props) {
  const cheio = PLANOS_PAGOS[slug].valorUnicoCentavos ?? 0;
  const parcelasMax = PARCELAS_MAX_PLANO_UNICO[slug] ?? 12;
  const opcoesParcelas = Array.from({ length: parcelasMax }, (_, i) => i + 1);
  const parcelasEscolhidas = Math.min(Math.max(parcelas, 1), parcelasMax);
  const totalPix = valorPlanoUnicoCentavos(slug, "pix", 1);
  const totalCartao = valorPlanoUnicoCentavos(slug, "parcelado", parcelasEscolhidas);
  const comDesconto = planoUnicoTemDesconto("parcelado", parcelasEscolhidas);

  return (
    <div style={{ marginBottom: "14px" }}>
      <div style={{ fontSize: "13px", fontWeight: 700, color: "#262626", marginBottom: "8px" }}>Escolha como quer pagar:</div>
      <div role="radiogroup" aria-label="Forma de pagamento" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <Opcao
          selecionada={metodo === "pix"}
          onClick={() => onEscolher("pix")}
          desabilitado={desabilitado}
          titulo={`Pix à vista · ${DESCONTO_PLANO_UNICO_PERCENTUAL}% de desconto`}
          preco={brl(totalPix)}
          linhaPreco={`de ${brl(cheio)} · por 12 meses`}
          detalhe="Pagamento único, sem renovação automática. O plano é liberado assim que o Pix for confirmado."
        />
        <Opcao
          selecionada={metodo === "parcelado"}
          onClick={() => onEscolher("parcelado")}
          desabilitado={desabilitado}
          titulo={`Cartão em até ${parcelasMax}x`}
          preco={`${parcelasEscolhidas}x de ${brl(Math.round(totalCartao / parcelasEscolhidas))}`}
          linhaPreco={comDesconto ? `total ${brl(totalCartao)} (${DESCONTO_PLANO_UNICO_PERCENTUAL}% de desconto)` : `total ${brl(totalCartao)}`}
          detalhe={`Sem juros. ${DESCONTO_PLANO_UNICO_PERCENTUAL}% de desconto em até ${DESCONTO_PLANO_UNICO_ATE_PARCELAS}x; de ${DESCONTO_PLANO_UNICO_ATE_PARCELAS + 1}x a ${parcelasMax}x, valor cheio. Não renova sozinho: quando os 12 meses acabarem, você renova se quiser.`}
        >
          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 }}>
            Em quantas parcelas?
            <select
              value={parcelasEscolhidas}
              onChange={(e) => onParcelas(Number(e.target.value))}
              disabled={desabilitado}
              style={{ flex: 1, padding: "8px 10px", border: "1px solid #CCC", borderRadius: "4px", fontSize: "13px", fontWeight: 600 }}
            >
              {opcoesParcelas.map((n) => {
                const total = valorPlanoUnicoCentavos(slug, "parcelado", n);
                return (
                  <option key={n} value={n}>
                    {n}x de {brl(Math.round(total / n))}
                    {planoUnicoTemDesconto("parcelado", n) ? ` (${DESCONTO_PLANO_UNICO_PERCENTUAL}% off)` : ""}
                  </option>
                );
              })}
            </select>
          </label>
        </Opcao>
      </div>
    </div>
  );
}

/** Texto do botão de confirmar, conforme a forma escolhida. */
export function rotuloConfirmarNacional(slug: PlanoPagoSlug, metodo: MetodoPagamentoPlano | null, parcelas: number): string {
  if (!metodo) return "Escolha uma forma de pagamento";
  if (metodo === "pix") return `Pagar ${brl(valorPlanoUnicoCentavos(slug, "pix", 1))} com Pix`;
  const total = valorPlanoUnicoCentavos(slug, "parcelado", parcelas);
  return parcelas === 1 ? `Pagar ${brl(total)} no cartão` : `Parcelar ${parcelas}x de ${brl(Math.round(total / parcelas))}`;
}

// Rótulo da forma de pagamento do contrato da Bienal do Rio. Fora de servico.ts (server-only) pra o painel admin usar também.
export function rotuloFormaPagamento(forma: string, parcelas = 1): string {
  if (forma === "pix") return "Pix à vista";
  if (forma === "cartao") return parcelas > 1 ? `Cartão de crédito em ${parcelas}x` : "Cartão de crédito à vista";
  return forma;
}

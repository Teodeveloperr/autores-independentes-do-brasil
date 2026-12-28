// Até quando o plano Autor Premium Nacional vale (AAAA-MM-DD, horário de Brasília), ou null se não houver data.
export function validadePlanoNacional(author: { planoParceladoAte: Date | null; planoConcedidoAdminAte: Date | null }): string | null {
  const ate = author.planoParceladoAte ?? author.planoConcedidoAdminAte;
  return ate ? ate.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : null;
}

export function brl(centavos: number) {
  return "R$ " + (centavos / 100).toFixed(2).replace(".", ",");
}

/** Como brl(), mas com separador de milhar (R$ 1.290,90): para os valores dos planos Nacional, que passam de mil reais. */
export function brlMilhar(centavos: number) {
  return "R$ " + (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function centavosFromInput(value: string) {
  const cleaned = value.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3},)/g, "");
  const normalized = cleaned.replace(",", ".");
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function initials(nome: string) {
  const parts = nome.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
  return initials || "AA";
}

export function firstName(nome: string) {
  return nome.trim().split(/\s+/)[0] || "Autor(a)";
}

export function formatEventoDia(diaInicio: number, diaFim: number | null | undefined) {
  return diaFim && diaFim > diaInicio ? `${diaInicio}-${diaFim}` : String(diaInicio);
}

const MESES_EVENTO_NOME = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MESES_EVENTO_SIGLA = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** "10 a 15 de janeiro de 2027" ou, em um dia só, "10 de janeiro de 2027". `mes` é a sigla guardada (JAN...DEZ). */
export function descreverDataEvento(diaInicio: number, diaFim: number | null | undefined, mes: string, ano: number): string {
  const i = MESES_EVENTO_SIGLA.indexOf(mes);
  const nomeMes = i >= 0 ? MESES_EVENTO_NOME[i] : mes.toLowerCase();
  const dias = diaFim && diaFim > diaInicio ? `${diaInicio} a ${diaFim}` : String(diaInicio);
  return `${dias} de ${nomeMes} de ${ano}`;
}

/** true se o último dia do evento já passou (fim do dia no horário de Brasília). */
export function eventoJaAconteceu(diaInicio: number, diaFim: number | null | undefined, mes: string, ano: number, agora: Date = new Date()): boolean {
  const i = MESES_EVENTO_SIGLA.indexOf(mes);
  if (i < 0) return false;
  const ultimoDia = diaFim && diaFim > diaInicio ? diaFim : diaInicio;
  // Fim do dia em Brasília (UTC-3) = 03:00 UTC do dia seguinte.
  return agora.getTime() >= Date.UTC(ano, i, ultimoDia + 1, 3, 0, 0);
}

// Proporção real da capa de um livro (largura/altura), pra exibi-lo no formato como ele é
// de verdade — retrato, quadrado ou paisagem — em vez de forçar sempre 3:4. Cai no 3:4
// padrão quando a dimensão não foi salva (capas enviadas antes dessa funcionalidade
// existir). Limitada a 1:2–2:1 pra uma capa fora do padrão não distorcer demais a grade.
export function capaAspectRatio(largura: number | null | undefined, altura: number | null | undefined): string {
  if (!largura || !altura) return "3/4";
  return String(Math.min(2, Math.max(0.5, largura / altura)));
}

export function sanitizeExternalUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

// Regras fixas do contrato de participação na 2ª Bienal do Livro de Sergipe 2027: pacotes, preços,
// pagamento, janela de horários e dados da contratada. Sem dependência de servidor, pra poder ser
// usado tanto na tela (grade de horários) quanto no PDF. Cópia separada do contrato do Rio
// (lib/contrato/config.ts): aqui não há desconto de Pix; só o de plano de assinatura (logado), e o cartão pode ser em 2x.

export const TEXTO_VERSAO = "bienal-sergipe-2027-v2";

export const SERIE_NUMERO = "SITE";
export const SUFIXO_NUMERO = "BIENALSE";

export function formatarNumeroContrato(numero: number): string {
  return `${SERIE_NUMERO}-${String(numero).padStart(3, "0")}/${SUFIXO_NUMERO}`;
}

export const NOME_EVENTO = "2ª Bienal do Livro de Sergipe 2027";

// O contrato de Sergipe só abre ao público quando a variável CONTRATO_SERGIPE_ABERTO for "true" (o texto
// ainda precisa da revisão do advogado). Fechado, a página mostra "indisponível" e nada é criado.
export function contratoSergipeAberto(): boolean {
  return process.env.CONTRATO_SERGIPE_ABERTO === "true";
}

export const WHATSAPP_NEGOCIADO_NUMERO = "5585999566375";
export const WHATSAPP_NEGOCIADO_EXIBIDO = "(85) 99956-6375";
export const WHATSAPP_NEGOCIADO_URL = `https://wa.me/${WHATSAPP_NEGOCIADO_NUMERO}?text=${encodeURIComponent(
  "Olá! Quero contratar a participação na 2ª Bienal do Livro de Sergipe 2027 com uma condição negociada."
)}`;

// Grupo de WhatsApp que aparece em popup depois do pagamento. Vem de variável de ambiente (nunca no código);
// enquanto não for informado, o popup não é exibido.
export function linkGrupoWhatsappSergipe(): string {
  return process.env.GRUPO_BIENAL_SERGIPE_URL ?? "";
}

// Repasse: de cada pagamento de contrato de Sergipe, 90% vai por Pix para o parceiro (Instituto Palavra que Liberta)
// e 10% fica com a plataforma. A chave é pública (já consta no regulamento do prêmio); as variáveis
// SERGIPE_PIX_CHAVE / SERGIPE_PIX_TIPO (CPF, CNPJ, EMAIL, PHONE ou EVP) permitem trocá-la sem mexer no código.
export const SERGIPE_PERCENTUAL_PARCEIRO = 90;
export const SERGIPE_PIX_PARCEIRO = { chave: "institutopalavraqueliberta@gmail.com", tipo: "EMAIL" } as const;

export function valorParceiroSergipeCentavos(valorPagoCentavos: number): number {
  return Math.round((valorPagoCentavos * SERGIPE_PERCENTUAL_PARCEIRO) / 100);
}

export const CONTRATADA = {
  razaoSocial: "LIGA DOS ILUSTRADORES, ESCRITORES E POETAS DE EUSÉBIO",
  nomeFantasia: "INSTITUTO PALAVRA QUE LIBERTA",
  cnpj: "34.465.218/0001-33",
  endereco: "Av. Coronel Cícero Sá, nº 1400, Centro, Eusébio/CE",
  representante: "AUTORES INDEPENDENTES DO BRASIL",
  email: process.env.EMAIL_CONTATO || "contato@autoresdobrasil.com.br",
};

export const PACOTES_CONTRATO = ["premium", "single", "lancamento"] as const;
export type PacoteContrato = (typeof PACOTES_CONTRATO)[number];

export type DireitosPacote = {
  nome: string;
  /** Preço de tabela (assinantes Premium/Premium+ logados têm desconto, ver calcularPrecoContrato). */
  valorCentavos: number;
  /** Blocos de lançamento (4h cada) que o autor escolhe na grade (Premium não escolhe horário). */
  periodosLancamento: number;
  /** Máximo de parcelas no cartão. */
  parcelasMax: number;
  resumo: string;
};

export const PACOTES: Record<PacoteContrato, DireitosPacote> = {
  premium: {
    nome: "Premium",
    valorCentavos: 200000,
    periodosLancamento: 0,
    parcelasMax: 2,
    resumo: "Presença completa em todos os dias e horários do evento, com acompanhamento contínuo da sua obra no stand.",
  },
  single: {
    nome: "Single",
    valorCentavos: 90000,
    periodosLancamento: 1,
    parcelasMax: 2,
    resumo: "Seu livro fica exposto de 04 a 08 de agosto, e você realiza um super lançamento presencial durante a programação.",
  },
  lancamento: {
    nome: "Lançamento",
    valorCentavos: 40000,
    periodosLancamento: 1,
    parcelasMax: 1,
    resumo: "Momento especial com até 4 horas dedicadas ao lançamento do seu livro durante a Bienal.",
  },
};

export function pacoteValido(valor: string): valor is PacoteContrato {
  return (PACOTES_CONTRATO as readonly string[]).includes(valor);
}

export type FormaPagamentoContrato = "pix" | "cartao";

export function formaPagamentoValida(valor: string): valor is FormaPagamentoContrato {
  return valor === "pix" || valor === "cartao";
}

/** Parcelas aceitas para o pacote e a forma de pagamento: Pix é sempre à vista; cartão até parcelasMax. */
export function parcelasValidas(pacote: PacoteContrato, forma: FormaPagamentoContrato, parcelas: number): boolean {
  if (!Number.isInteger(parcelas) || parcelas < 1) return false;
  if (forma === "pix") return parcelas === 1;
  return parcelas <= PACOTES[pacote].parcelasMax;
}

// Desconto por plano de assinatura (Premium 10%, Premium+ 20%). Só com a pessoa logada e só no Pix ou no cartão à vista;
// no cartão em 2x vale o valor de tabela.
export const DESCONTO_PLANO_PERCENTUAL: Record<string, number> = {
  "Autor Premium": 10,
  "Autor Premium Nacional": 10,
  "Autor Premium+ Nacional": 10,
  "Autor Premium+": 20,
};

export type PrecoContrato = {
  tabelaCentavos: number;
  descontoPercentual: number;
  valorCentavos: number;
};

/** O valor vem sempre do servidor: o que chega do navegador nunca é usado. */
export function calcularPrecoContrato(pacote: PacoteContrato, planoAutor: string | null | undefined, parcelas = 1): PrecoContrato {
  const tabelaCentavos = PACOTES[pacote].valorCentavos;
  const descontoPercentual = parcelas > 1 ? 0 : (planoAutor && DESCONTO_PLANO_PERCENTUAL[planoAutor]) || 0;
  const valorCentavos = Math.round(tabelaCentavos * (1 - descontoPercentual / 100));
  return { tabelaCentavos, descontoPercentual, valorCentavos };
}

export function descricaoPagamentoContrato(forma: FormaPagamentoContrato, parcelas: number): string {
  if (forma === "pix") return "PIX À VISTA";
  return parcelas > 1 ? `CARTÃO DE CRÉDITO EM ${parcelas}X` : "CARTÃO DE CRÉDITO À VISTA";
}

// Agenda do lançamento: dias da Bienal, janela de funcionamento e blocos de 4h a partir das 9h (abertura da Bienal).
// Até 4 autores podem lançar no mesmo bloco (CAPACIDADE_PERIODO). A Bienal fecha às 21h, então são 3 blocos por dia (9h, 13h e 17h).
export const DIAS_BIENAL = ["2027-08-04", "2027-08-05", "2027-08-06", "2027-08-07", "2027-08-08"] as const;

export const HORA_ABERTURA = 9;
export const HORA_FECHAMENTO = 21;
export const DURACAO_PERIODO_HORAS = 4;
/** Quantos autores cabem no mesmo dia e horário. */
export const CAPACIDADE_PERIODO = 4;

/** Horas de início dos blocos de 4h do dia (9, 13, 17). */
export function horasDosPeriodos(): number[] {
  const horas: number[] = [];
  for (let h = HORA_ABERTURA; h + DURACAO_PERIODO_HORAS <= HORA_FECHAMENTO; h += DURACAO_PERIODO_HORAS) horas.push(h);
  return horas;
}

/** Horas de início que o pacote aceita (o Lançamento ocupa 2 períodos seguidos e precisa caber no dia). */
export function horasInicioDoPacote(pacote: PacoteContrato): number[] {
  const periodos = PACOTES[pacote].periodosLancamento;
  if (periodos === 0) return [];
  return horasDosPeriodos().filter((h) => h + periodos * DURACAO_PERIODO_HORAS <= HORA_FECHAMENTO);
}

/** Todos os blocos que a escolha ocupa (hoje sempre 1: Single e Lançamento usam um bloco de 4h). */
export function periodosOcupados(pacote: PacoteContrato, horaInicio: number): number[] {
  const periodos = PACOTES[pacote].periodosLancamento;
  return Array.from({ length: periodos }, (_, i) => horaInicio + i * DURACAO_PERIODO_HORAS);
}

export const MINUTOS_RESERVA_ANTES_ASSINAR = 30;
export const HORAS_RESERVA_APOS_ASSINAR = 24;

export type HorarioEscolhido = { dia: string; horaInicio: number };

export function chaveHorario(h: HorarioEscolhido): string {
  return `${h.dia}|${h.horaInicio}`;
}

export function rotuloHorario(h: HorarioEscolhido, pacote: PacoteContrato): string {
  const [ano, mes, dia] = h.dia.split("-");
  const fim = h.horaInicio + PACOTES[pacote].periodosLancamento * DURACAO_PERIODO_HORAS;
  return `Lançamento: ${dia}/${mes}/${ano}, das ${String(h.horaInicio).padStart(2, "0")}h às ${String(fim).padStart(2, "0")}h`;
}

export const ESTADOS_BR = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const FRASE_ACEITE =
  "Li o contrato por inteiro e concordo com todas as suas cláusulas. Reconheço a validade desta assinatura eletrônica e aceito assinar por este meio.";

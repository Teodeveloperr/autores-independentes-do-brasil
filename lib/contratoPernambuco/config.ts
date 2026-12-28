// Regras fixas do contrato de participação na XVI Bienal Internacional do Livro de Pernambuco 2027: pacotes, preços,
// pagamento, agenda e dados da contratada. Sem dependência de servidor, pra poder ser usado tanto na tela
// (escolha de dias e horários) quanto no PDF. Cópia separada dos contratos do Rio e de Sergipe: pagamento e descontos
// como o Rio (cartão em até 2x nos pacotes maiores; desconto só de assinante Premium/Premium+ logado, só no Pix e à vista).

export const TEXTO_VERSAO = "bienal-pernambuco-2027-v2";

export const SERIE_NUMERO = "SITE";
export const SUFIXO_NUMERO = "BIENALPE";

export function formatarNumeroContrato(numero: number): string {
  return `${SERIE_NUMERO}-${String(numero).padStart(3, "0")}/${SUFIXO_NUMERO}`;
}

export const NOME_EVENTO = "XVI Bienal Internacional do Livro de Pernambuco 2027";

// O contrato de Pernambuco só abre ao público quando a variável CONTRATO_PERNAMBUCO_ABERTO for "true" (o texto
// ainda precisa da revisão do advogado). Fechado, a página mostra "indisponível" e nada é criado.
export function contratoPernambucoAberto(): boolean {
  return process.env.CONTRATO_PERNAMBUCO_ABERTO === "true";
}

export const WHATSAPP_NEGOCIADO_NUMERO = "5585999566375";
export const WHATSAPP_NEGOCIADO_EXIBIDO = "(85) 99956-6375";
export const WHATSAPP_NEGOCIADO_URL = `https://wa.me/${WHATSAPP_NEGOCIADO_NUMERO}?text=${encodeURIComponent(
  "Olá! Quero contratar a participação na XVI Bienal Internacional do Livro de Pernambuco 2027 com uma condição negociada."
)}`;

// Grupo de WhatsApp que aparece em popup depois do pagamento. Vem de variável de ambiente (nunca no código);
// enquanto não for informado, o popup não é exibido.
export function linkGrupoWhatsappPernambuco(): string {
  return process.env.GRUPO_BIENAL_PERNAMBUCO_URL ?? "";
}

// Repasse: de cada pagamento de contrato de Pernambuco, 90% vai por Pix para o parceiro (Instituto Palavra que Liberta)
// e 10% fica com a plataforma. A chave é pública (já consta no regulamento do prêmio); as variáveis
// PERNAMBUCO_PIX_CHAVE / PERNAMBUCO_PIX_TIPO (CPF, CNPJ, EMAIL, PHONE ou EVP) permitem trocá-la sem mexer no código.
export const PERNAMBUCO_PERCENTUAL_PARCEIRO = 90;
export const PERNAMBUCO_PIX_PARCEIRO = { chave: "institutopalavraqueliberta@gmail.com", tipo: "EMAIL" } as const;

export function valorParceiroPernambucoCentavos(valorPagoCentavos: number): number {
  return Math.round((valorPagoCentavos * PERNAMBUCO_PERCENTUAL_PARCEIRO) / 100);
}

export const CONTRATADA = {
  razaoSocial: "LIGA DOS ILUSTRADORES, ESCRITORES E POETAS DE EUSÉBIO",
  nomeFantasia: "INSTITUTO PALAVRA QUE LIBERTA",
  cnpj: "34.465.218/0001-33",
  endereco: "Av. Coronel Cícero Sá, nº 1400, Centro, Eusébio/CE",
  representante: "AUTORES INDEPENDENTES DO BRASIL",
  email: process.env.EMAIL_CONTATO || "contato@autoresdobrasil.com.br",
};

export const PACOTES_CONTRATO = ["premium", "standard", "single", "lancamento"] as const;
export type PacoteContrato = (typeof PACOTES_CONTRATO)[number];

/** O que o autor escolhe na agenda: nada (Premium), alguns dias de presença (Standard e Single) ou um bloco de lançamento. */
export type TipoAgenda = "nenhuma" | "dias" | "bloco";

export type DireitosPacote = {
  nome: string;
  /** Preço de tabela (assinantes Premium/Premium+ logados têm desconto, ver calcularPrecoContrato). */
  valorCentavos: number;
  tipoAgenda: TipoAgenda;
  /** Quantos dias de presença o autor escolhe (tipoAgenda "dias"). */
  diasPresenca: number;
  /** Máximo de parcelas no cartão. */
  parcelasMax: number;
  resumo: string;
};

export const PACOTES: Record<PacoteContrato, DireitosPacote> = {
  premium: {
    nome: "Premium",
    valorCentavos: 350000,
    tipoAgenda: "nenhuma",
    diasPresenca: 0,
    parcelasMax: 2,
    resumo: "Você e seu livro todos os dias de evento, com acompanhamento contínuo.",
  },
  standard: {
    nome: "Standard",
    valorCentavos: 200000,
    tipoAgenda: "dias",
    diasPresenca: 3,
    parcelasMax: 2,
    resumo: "Seu livro todos os dias e você participa por 3 dias de evento, 6 horas diárias.",
  },
  single: {
    nome: "Single",
    valorCentavos: 100000,
    tipoAgenda: "dias",
    diasPresenca: 2,
    parcelasMax: 2,
    resumo: "Seu livro todos os dias e você em 2 dias de evento.",
  },
  lancamento: {
    nome: "Lançamento",
    valorCentavos: 45000,
    tipoAgenda: "bloco",
    diasPresenca: 0,
    parcelasMax: 1,
    resumo: "Sessão de lançamento de até 2 horas com autógrafos durante o evento.",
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

// Agenda. A Bienal vai de 01 a 10 de outubro de 2027 (de sexta a domingo). Funcionamento: segunda a sexta, das 9h às
// 21h; sábados e domingos, das 10h às 21h. O Lançamento é um bloco de 2h a partir da abertura do dia, com capacidade
// de 4 por bloco. Os dias de presença do Standard e do Single não têm limite de vagas (a equipe organiza o estande).
export const DIAS_BIENAL = [
  "2027-10-01",
  "2027-10-02",
  "2027-10-03",
  "2027-10-04",
  "2027-10-05",
  "2027-10-06",
  "2027-10-07",
  "2027-10-08",
  "2027-10-09",
  "2027-10-10",
] as const;

export const HORA_FECHAMENTO = 21;
export const DURACAO_BLOCO_HORAS = 2;
/** Quantos autores cabem no mesmo bloco de lançamento (dia e horário). */
export const CAPACIDADE_BLOCO = 4;
/** Quantos autores cabem no mesmo dia de presença (Standard e Single). */
export const CAPACIDADE_DIA = 4;
/** Hora de início gravada nas reservas de "dia de presença" (sem horário): fica fora do controle de capacidade. */
export const HORA_DIA_INTEIRO = 0;

function ehFimDeSemana(dia: string): boolean {
  const d = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
}

/** Hora de abertura do dia: 9h de segunda a sexta, 10h aos sábados e domingos. */
export function horaAbertura(dia: string): number {
  return ehFimDeSemana(dia) ? 10 : 9;
}

/** Horas de início dos blocos de 2h do dia (9, 11, ..., 19 na semana; 10, 12, ..., 18 no fim de semana). */
export function horasDosBlocos(dia: string): number[] {
  const horas: number[] = [];
  for (let h = horaAbertura(dia); h + DURACAO_BLOCO_HORAS <= HORA_FECHAMENTO; h += DURACAO_BLOCO_HORAS) horas.push(h);
  return horas;
}

export const MINUTOS_RESERVA_ANTES_ASSINAR = 30;
export const HORAS_RESERVA_APOS_ASSINAR = 24;

export type HorarioEscolhido = { dia: string; horaInicio: number };

export function chaveHorario(h: HorarioEscolhido): string {
  return `${h.dia}|${h.horaInicio}`;
}

function dataCurta(dia: string): string {
  const [ano, mes, d] = dia.split("-");
  return `${d}/${mes}/${ano}`;
}

/** Texto de uma escolha da agenda, conforme o pacote (bloco de lançamento ou dia de presença). */
export function rotuloHorario(h: HorarioEscolhido, pacote: PacoteContrato): string {
  if (PACOTES[pacote].tipoAgenda === "bloco") {
    const fim = h.horaInicio + DURACAO_BLOCO_HORAS;
    return `Lançamento: ${dataCurta(h.dia)}, das ${String(h.horaInicio).padStart(2, "0")}h às ${String(fim).padStart(2, "0")}h`;
  }
  return `Presença: ${dataCurta(h.dia)}`;
}

export const ESTADOS_BR = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const FRASE_ACEITE =
  "Li o contrato por inteiro e concordo com todas as suas cláusulas. Reconheço a validade desta assinatura eletrônica e aceito assinar por este meio.";

// Regras fixas do contrato de participação na XVI Bienal Internacional do Livro do Ceará 2027: pacotes, preços,
// pagamento, agenda e dados da contratada. Sem dependência de servidor, pra poder ser usado tanto na tela
// (escolha de dias e horários) quanto no PDF. Cópia separada dos contratos do Rio e de Sergipe: pagamento e descontos
// como o Rio (cartão em até 2x nos pacotes maiores; desconto só de assinante Premium/Premium+ logado, só no Pix e à vista).

export const TEXTO_VERSAO = "bienal-ceara-2027-v1";

export const SERIE_NUMERO = "SITE";
export const SUFIXO_NUMERO = "BIENALCE";

export function formatarNumeroContrato(numero: number): string {
  return `${SERIE_NUMERO}-${String(numero).padStart(3, "0")}/${SUFIXO_NUMERO}`;
}

export const NOME_EVENTO = "XVI Bienal Internacional do Livro do Ceará 2027";

// O contrato de Ceara só abre ao público quando a variável CONTRATO_CEARA_ABERTO for "true" (o texto
// ainda precisa da revisão do advogado). Fechado, a página mostra "indisponível" e nada é criado.
export function contratoCearaAberto(): boolean {
  return process.env.CONTRATO_CEARA_ABERTO === "true";
}

export const WHATSAPP_NEGOCIADO_NUMERO = "5585999566375";
export const WHATSAPP_NEGOCIADO_EXIBIDO = "(85) 99956-6375";
export const WHATSAPP_NEGOCIADO_URL = `https://wa.me/${WHATSAPP_NEGOCIADO_NUMERO}?text=${encodeURIComponent(
  "Olá! Quero contratar a participação na XVI Bienal Internacional do Livro do Ceará 2027 com uma condição negociada."
)}`;

// Grupo de WhatsApp que aparece em popup depois do pagamento. Vem de variável de ambiente (nunca no código);
// enquanto não for informado, o popup não é exibido.
export function linkGrupoWhatsappCeara(): string {
  return process.env.GRUPO_BIENAL_CEARA_URL ?? "";
}

// Repasse: de cada pagamento de contrato de Ceara, 90% vai por Pix para o parceiro (Instituto Palavra que Liberta)
// e 10% fica com a plataforma. A chave é pública (já consta no regulamento do prêmio); as variáveis
// CEARA_PIX_CHAVE / CEARA_PIX_TIPO (CPF, CNPJ, EMAIL, PHONE ou EVP) permitem trocá-la sem mexer no código.
export const CEARA_PERCENTUAL_PARCEIRO = 90;
export const CEARA_PIX_PARCEIRO = { chave: "institutopalavraqueliberta@gmail.com", tipo: "EMAIL" } as const;

export function valorParceiroCearaCentavos(valorPagoCentavos: number): number {
  return Math.round((valorPagoCentavos * CEARA_PERCENTUAL_PARCEIRO) / 100);
}

export const CONTRATADA = {
  razaoSocial: "LIGA DOS ILUSTRADORES, ESCRITORES E POETAS DE EUSÉBIO",
  nomeFantasia: "INSTITUTO PALAVRA QUE LIBERTA",
  cnpj: "34.465.218/0001-33",
  endereco: "Av. Coronel Cícero Sá, nº 1400, Centro, Eusébio/CE",
  representante: "AUTORES INDEPENDENTES DO BRASIL",
  email: process.env.EMAIL_CONTATO || "contato@autoresdobrasil.com.br",
};

export const PACOTES_CONTRATO = ["premium", "standard", "single"] as const;
export type PacoteContrato = (typeof PACOTES_CONTRATO)[number];

/** O que o autor escolhe na agenda: nada (Premium) ou alguns dias de presença (Standard: 3 dias; Single: 1 dia). */
export type TipoAgenda = "nenhuma" | "dias";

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
    valorCentavos: 250000,
    tipoAgenda: "nenhuma",
    diasPresenca: 0,
    parcelasMax: 2,
    resumo: "Você participa durante todos os dias do evento, com o seu livro disponível todos os dias de programação.",
  },
  standard: {
    nome: "Standard",
    valorCentavos: 150000,
    tipoAgenda: "dias",
    diasPresenca: 3,
    parcelasMax: 2,
    resumo: "Você participa presencialmente por 3 dias do evento, com o seu livro disponível durante todos os dias da Bienal.",
  },
  single: {
    nome: "Single",
    valorCentavos: 80000,
    tipoAgenda: "dias",
    diasPresenca: 1,
    parcelasMax: 2,
    resumo: "Você participa presencialmente em 1 dia do evento, durante 6 horas, com o seu livro disponível todos os dias da Bienal.",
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

// Agenda. A Bienal vai de 02 a 11 de abril de 2027 (de sexta a domingo), no Centro de Eventos do Ceará, em Fortaleza/CE.
// O Premium não escolhe nada. O Standard escolhe 3 dias de presença e o Single, 1 dia; os dias de presença não têm
// mais que CAPACIDADE_DIA autores (a equipe organiza o estande) e são gravados com HORA_DIA_INTEIRO.
export const DIAS_BIENAL = [
  "2027-04-02",
  "2027-04-03",
  "2027-04-04",
  "2027-04-05",
  "2027-04-06",
  "2027-04-07",
  "2027-04-08",
  "2027-04-09",
  "2027-04-10",
  "2027-04-11",
] as const;

/** Quantos autores cabem no mesmo dia de presença (Standard e Single somados). */
export const CAPACIDADE_DIA = 4;

/** Hora de início gravada nas reservas de "dia de presença" (sem horário): fica fora de qualquer controle de capacidade. */
export const HORA_DIA_INTEIRO = 0;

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

/** Texto de uma escolha da agenda (dia de presença). */
export function rotuloHorario(h: HorarioEscolhido): string {
  return `Presença: ${dataCurta(h.dia)}`;
}

export const ESTADOS_BR = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const FRASE_ACEITE =
  "Li o contrato por inteiro e concordo com todas as suas cláusulas. Reconheço a validade desta assinatura eletrônica e aceito assinar por este meio.";

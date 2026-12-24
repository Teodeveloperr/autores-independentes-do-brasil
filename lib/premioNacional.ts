// 1º Prêmio de Literatura Nacional Independente – 2027 (Edital nº 01/2027): regras, campos do formulário e validação.
// É um prêmio SEPARADO do "1º Prêmio Autores do Brasil de Literatura 2027" (lib/premio.ts), que segue no ar. Usado no
// navegador e no servidor, por isso não importa nada de servidor. Pagamento, e-mails e repasse: lib/premioNacionalPagamento.ts.

/** Taxa de inscrição por manuscrito (edital, cláusula 6.3), em centavos. */
export const PREMIO_NACIONAL_VALOR_CENTAVOS = 9900;

/** Inscrições: abrem em 14/12/2026 e encerram em 23/03/2027, às 23h59 de Brasília (edital, 6.1; decisão de 14/12/2026). */
export const PREMIO_NACIONAL_ABERTURA = new Date("2026-12-14T00:00:00-03:00");
export const PREMIO_NACIONAL_ENCERRAMENTO = new Date("2027-03-23T23:59:59-03:00");

export type SituacaoInscricoesPremioNacional = "em-breve" | "abertas" | "encerradas";

export function situacaoInscricoesPremioNacional(agora: Date = new Date()): SituacaoInscricoesPremioNacional {
  if (agora < PREMIO_NACIONAL_ABERTURA) return "em-breve";
  if (agora > PREMIO_NACIONAL_ENCERRAMENTO) return "encerradas";
  return "abertas";
}

/** Estorno e dúvidas do pagamento: mesmo WhatsApp da organização do outro prêmio. */
export const PREMIO_NACIONAL_WHATSAPP = "(79) 99182-1546";
export const PREMIO_NACIONAL_WHATSAPP_LINK = "https://wa.me/5579991821546";

/**
 * Pagamento pela plataforma (Asaas): a taxa paga é dividida 90% para o Instituto Palavra que Liberta (Pix na hora em que o saldo
 * fica disponível) e 10% para a plataforma, que absorve a tarifa da Asaas. Mesma conta e mesma regra do outro prêmio.
 * Pode ser trocada pelas variáveis de ambiente PREMIO_PIX_CHAVE e PREMIO_PIX_TIPO (as mesmas do outro prêmio).
 */
export const PREMIO_NACIONAL_PIX_INSTITUTO = { chave: "institutopalavraqueliberta@gmail.com", tipo: "EMAIL", favorecido: "Instituto Palavra que Liberta" } as const;
export const PREMIO_NACIONAL_REPASSE_PERCENTUAL = 90;

/** Valor, em centavos, que sai para o Instituto de uma taxa paga (arredonda para baixo). */
export function repasseInstitutoPremioNacionalCentavos(valorPagoCentavos: number): number {
  return Math.floor((valorPagoCentavos * PREMIO_NACIONAL_REPASSE_PERCENTUAL) / 100);
}

export type FormaPagamentoPremioNacional = "pix" | "cartao";
export type PagamentoStatusPremioNacional = "aguardando" | "pago" | "cancelado" | "estornado";

/** Para onde vão as inscrições. Pode ser trocado pela variável de ambiente PREMIO_NACIONAL_EMAIL_DESTINO. */
export const PREMIO_NACIONAL_EMAIL_PADRAO = "drdenireis@gmail.com";
/** Cópia de segurança de cada inscrição. Pode ser trocada pela variável de ambiente PREMIO_NACIONAL_EMAIL_COPIA. */
export const PREMIO_NACIONAL_EMAIL_COPIA = "magisterrapha@gmail.com";

/**
 * Os manuscritos ficam no armazenamento privado até esta data (depois do resultado final de 07/04/2027 e do prazo de recursos),
 * e só então são apagados. Antes disso, só as pastas de envio abandonadas (sem pagamento) são limpas.
 */
export const PREMIO_NACIONAL_ARQUIVOS_ATE = new Date("2027-07-31T23:59:59-03:00");
/** Quanto tempo vale o link de download do e-mail da organização (o admin gera links novos quando quiser). */
export const PREMIO_NACIONAL_LINK_DIAS = 90;

// ── Manuscrito ──────────────────────────────────────────────────────────────────────────────────────────────

/** Extensão mínima e máxima do manuscrito, em caracteres COM espaços (edital 6.6; decisão de 14/12/2026). */
export const PREMIO_NACIONAL_CARACTERES_MIN = 120_000;
export const PREMIO_NACIONAL_CARACTERES_MAX = 600_000;

/**
 * O que fazer com o manuscrito fora do limite de caracteres: "recusar" (a inscrição não segue, a pessoa troca o arquivo) ou
 * "conferir" (a inscrição segue, marcada para a organização conferir à mão). Decisão de 24/12/2026: não há trava, qualquer obra
 * pode ser inscrita e a bancada decide depois; a contagem só aparece como informação no admin. Quando a contagem não é possível (PDF sem texto, arquivo ilegível), a inscrição sempre segue marcada para conferir.
 */
export const PREMIO_NACIONAL_FORA_DO_LIMITE: "recusar" | "conferir" = "conferir";

/** Tolerância na contagem de PDF, que é aproximada (o texto sai picotado em blocos): 5% além dos limites ainda passa para conferência. */
export const PREMIO_NACIONAL_MARGEM_PDF = 0.05;

export const PREMIO_NACIONAL_MANUSCRITO = {
  rotulo: "Manuscrito completo",
  extensoes: ["pdf", "docx"],
  maxBytes: 30 * 1024 * 1024,
  dica: "PDF ou DOCX, até 30 MB",
} as const;

const TIPOS: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function tipoDoManuscrito(extensao: string): string | null {
  return TIPOS[extensao] ?? null;
}

/** Extensão normalizada do nome do arquivo ("Livro.DOCX" → "docx"), ou null. */
export function extensaoDoManuscrito(nome: string): string | null {
  const m = nome.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : null;
}

/** Confere o arquivo escolhido: devolve a mensagem do problema, ou null. */
export function validarManuscrito(nome: string, bytes: number): string | null {
  const ext = extensaoDoManuscrito(nome);
  if (!ext || !(PREMIO_NACIONAL_MANUSCRITO.extensoes as readonly string[]).includes(ext)) return `Manuscrito: formato não aceito (${PREMIO_NACIONAL_MANUSCRITO.dica}).`;
  if (bytes <= 0) return "Manuscrito: o arquivo está vazio.";
  if (bytes > PREMIO_NACIONAL_MANUSCRITO.maxBytes) return `Manuscrito: o arquivo passa do limite (${PREMIO_NACIONAL_MANUSCRITO.dica}).`;
  return null;
}

export function prefixoPremioNacional(pasta: string): string {
  return `premio-nacional/${pasta}/`;
}

export function caminhoManuscritoPremioNacional(pasta: string, extensao: string): string {
  return `${prefixoPremioNacional(pasta)}manuscrito.${extensao}`;
}

/** Resultado da conferência da extensão do manuscrito: ok, recusa (mensagem para a pessoa) ou conferir (marca para a organização). */
export type ResultadoContagem = { situacao: "ok" } | { situacao: "recusar"; mensagem: string } | { situacao: "conferir"; motivo: string };

/**
 * Compara a contagem de caracteres com o edital. `caracteres` null = não foi possível contar. `aproximada` = contagem de PDF.
 * Função pura (testável): a leitura do arquivo fica em lib/premioNacionalTexto.ts.
 */
export function avaliarContagemPremioNacional(caracteres: number | null, aproximada: boolean): ResultadoContagem {
  if (caracteres == null) return { situacao: "conferir", motivo: "Não foi possível contar os caracteres do arquivo (PDF sem texto selecionável ou arquivo ilegível)." };
  const formato = (n: number) => n.toLocaleString("pt-BR");
  const margem = aproximada ? PREMIO_NACIONAL_MARGEM_PDF : 0;
  const min = PREMIO_NACIONAL_CARACTERES_MIN;
  const max = PREMIO_NACIONAL_CARACTERES_MAX;
  if (caracteres >= min && caracteres <= max) return { situacao: "ok" };

  const abaixo = caracteres < min;
  const dentroDaMargem = abaixo ? caracteres >= min * (1 - margem) : caracteres <= max * (1 + margem);
  const descricao = abaixo
    ? `O manuscrito tem cerca de ${formato(caracteres)} caracteres, abaixo do mínimo de ${formato(min)} (edital, item 6.6).`
    : `O manuscrito tem cerca de ${formato(caracteres)} caracteres, acima do máximo de ${formato(max)} (edital, item 6.6).`;
  if (dentroDaMargem) return { situacao: "conferir", motivo: `${descricao} Contagem aproximada (PDF), dentro da margem de ${Math.round(margem * 100)}%.` };
  if (PREMIO_NACIONAL_FORA_DO_LIMITE === "conferir") return { situacao: "conferir", motivo: descricao };
  return { situacao: "recusar", mensagem: `${descricao} A contagem considera os espaços. Ajuste o arquivo e envie de novo.` };
}

// ── Campos do formulário ────────────────────────────────────────────────────────────────────────────────────

/** Gêneros do item 4.3 do edital (a lista é exemplificativa: há "Outras expressões e gêneros literários"). */
export const PREMIO_NACIONAL_GENEROS = [
  "Romance",
  "Conto",
  "Crônica",
  "Poesia",
  "Literatura infantil",
  "Literatura juvenil",
  "Literatura fantástica",
  "Ficção científica",
  "Suspense e mistério",
  "Literatura policial",
  "Biografia e autobiografia",
  "Memórias e relatos",
  "Não ficção literária",
  "Literatura de temática social",
  "Literatura de matriz africana e indígena",
  "Outras expressões e gêneros literários",
] as const;

export const UFS_BRASIL = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;

/** Versão do texto das declarações: vai junto do registro do aceite, para provar o que a pessoa aceitou. */
export const PREMIO_NACIONAL_DECLARACOES_VERSAO = "premio-nacional-2027-v1";

export const PREMIO_NACIONAL_SINOPSE = { min: 50, max: 3000 } as const;
export const PREMIO_NACIONAL_BIOGRAFIA = { min: 30, max: 2000 } as const;

export type DadosInscricaoPremioNacional = {
  nome: string;
  nomeArtistico: string;
  email: string;
  telefone: string;
  cidade: string;
  uf: string;
  titulo: string;
  genero: string;
  sinopse: string;
  biografia: string;
  /** Obra em coautoria (edital, cláusula 9): quem inscreve é o responsável e os demais entram só nos créditos. */
  coautoria: boolean;
  coautores: string;
};

/** As quatro declarações do formulário (edital 5.1, 6.5-V e 9.6). Todas precisam estar marcadas. */
export type DeclaracoesPremioNacional = {
  autoriaIneditismo: boolean;
  /** Só exigida quando há coautoria. */
  autorizacaoCoautores: boolean;
  regulamento: boolean;
  dados: boolean;
};

/** Passo "A obra": título, gênero, sinopse e coautoria. Devolve a mensagem do primeiro problema, ou null. */
export function validarObraPremioNacional(d: Pick<DadosInscricaoPremioNacional, "titulo" | "genero" | "sinopse" | "coautoria" | "coautores">): string | null {
  const titulo = String(d.titulo ?? "").trim();
  const sinopse = String(d.sinopse ?? "").trim();
  const coautores = String(d.coautores ?? "").trim();
  if (titulo.length < 1 || titulo.length > 200) return "Informe o título da obra.";
  if (!(PREMIO_NACIONAL_GENEROS as readonly string[]).includes(d.genero)) return "Escolha o gênero literário.";
  if (sinopse.length < PREMIO_NACIONAL_SINOPSE.min || sinopse.length > PREMIO_NACIONAL_SINOPSE.max) {
    return `A sinopse precisa ter entre ${PREMIO_NACIONAL_SINOPSE.min} e ${PREMIO_NACIONAL_SINOPSE.max} caracteres.`;
  }
  if (d.coautoria && (coautores.length < 3 || coautores.length > 500)) return "Informe o nome dos coautores.";
  return null;
}

/** Passo "O autor": nome, contato, cidade e biografia. Devolve a mensagem do primeiro problema, ou null. */
export function validarAutorPremioNacional(d: Pick<DadosInscricaoPremioNacional, "nome" | "nomeArtistico" | "email" | "telefone" | "cidade" | "uf" | "biografia">): string | null {
  const nome = String(d.nome ?? "").trim();
  const nomeArtistico = String(d.nomeArtistico ?? "").trim();
  const email = String(d.email ?? "").trim();
  const telefone = String(d.telefone ?? "").trim();
  const cidade = String(d.cidade ?? "").trim();
  const biografia = String(d.biografia ?? "").trim();
  if (nome.length < 2 || nome.length > 150) return "Informe o seu nome completo.";
  if (nomeArtistico.length < 1 || nomeArtistico.length > 150) return "Informe o seu nome artístico (pode ser igual ao nome completo).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Informe um e-mail de contato válido.";
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13 || telefone.length > 30) return "Informe um telefone/WhatsApp de contato com DDD.";
  if (cidade.length < 2 || cidade.length > 100) return "Informe a sua cidade.";
  if (!(UFS_BRASIL as readonly string[]).includes(d.uf)) return "Escolha o seu estado.";
  if (biografia.length < PREMIO_NACIONAL_BIOGRAFIA.min || biografia.length > PREMIO_NACIONAL_BIOGRAFIA.max) {
    return `A apresentação biográfica precisa ter entre ${PREMIO_NACIONAL_BIOGRAFIA.min} e ${PREMIO_NACIONAL_BIOGRAFIA.max} caracteres.`;
  }
  return null;
}

/** Confere todos os campos de texto (obra e autor). Devolve a mensagem do primeiro problema, ou null. */
export function validarDadosPremioNacional(d: DadosInscricaoPremioNacional): string | null {
  return validarObraPremioNacional(d) ?? validarAutorPremioNacional(d);
}

export function validarDeclaracoesPremioNacional(dec: DeclaracoesPremioNacional, coautoria: boolean): string | null {
  if (!dec?.autoriaIneditismo) return "Marque a declaração de autoria e ineditismo.";
  if (coautoria && !dec.autorizacaoCoautores) return "Marque a declaração de que você tem a autorização dos coautores.";
  if (!dec.regulamento) return "É preciso aceitar o regulamento do prêmio.";
  if (!dec.dados) return "É preciso autorizar o uso dos seus dados para a inscrição.";
  return null;
}

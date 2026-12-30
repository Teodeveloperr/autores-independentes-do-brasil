// "Autor Premium" é o plano ANTIGO: continua existindo para quem já assina (recorrente), mas não é mais
// vendido. Quem contrata hoje leva o "Autor Premium Nacional" (mesmos benefícios + participação em bienais).
export const PLANO_PREMIUM_NACIONAL = "Autor Premium Nacional";

// "Autor Premium+" é o plano ANTIGO: continua para quem já assina (recorrente), mas não é mais vendido.
// Quem contrata hoje leva o "Autor Premium+ Nacional" (mesmos benefícios + 16h de participação em até 4 bienais).
export const PLANO_PREMIUM_PLUS_NACIONAL = "Autor Premium+ Nacional";

// Planos de EDITORA: a editora se cadastra como uma conta de autor (com o nome da editora), paga o plano e, dentro do
// painel, cadastra os autores dela. Pagamento único de 12 meses, com as mesmas regras de parcelamento e desconto dos Nacional.
export const PLANO_EDITORA_PARCEIRA = "Editora Parceira";
export const PLANO_EDITORA_PREMIUM = "Editora Premium";
export const PLANOS_EDITORA = [PLANO_EDITORA_PARCEIRA, PLANO_EDITORA_PREMIUM];

export function ehPlanoEditora(plano: string) {
  return PLANOS_EDITORA.includes(plano);
}

// Perfil de um autor cadastrado por uma editora: aparece no site (página, galeria, agenda), mas não vende livros.
export const PLANO_AUTOR_EDITORA = "Autor de Editora";
export const AUTORES_MAX_EDITORA_PARCEIRA = 10;
export const AUTORES_MAX_EDITORA_PREMIUM = 25;
export const FOTOS_MAX_AUTOR_EDITORA = 10;
export const EVENTOS_MAX_AUTOR_EDITORA = 3;
export const LIVROS_MAX_AUTOR_EDITORA = 10;

/** Livro de autor cadastrado por editora: aparece na vitrine para divulgação, mas não é vendido pela plataforma. */
/**
 * O livro pode ir ao carrinho? Livro de autor comum: pelo plano do autor. Livro de autor cadastrado por editora (sem plano próprio):
 * só se tiver preço, o que só a Editora Premium consegue cadastrar. O checkout confere o plano da editora no servidor.
 */
export function livroPodeSerVendido(plano: string, precoCentavos: number) {
  return podeVenderLivros(plano) || (plano === PLANO_AUTOR_EDITORA && precoCentavos > 0);
}

export function ehAutorDeEditora(plano: string) {
  return plano === PLANO_AUTOR_EDITORA;
}
export const BIO_MAX_AUTOR_EDITORA = 300;

/** Quantos autores a editora pode cadastrar no plano dela (0 = o plano não permite). */
export function limiteAutoresEditora(plano: string): number {
  if (plano === PLANO_EDITORA_PARCEIRA) return AUTORES_MAX_EDITORA_PARCEIRA;
  if (plano === PLANO_EDITORA_PREMIUM) return AUTORES_MAX_EDITORA_PREMIUM;
  return 0;
}

export const TODOS_PLANOS = ["Iniciante", "Autor Essencial", "Autor Premium", PLANO_PREMIUM_NACIONAL, "Autor Premium+", PLANO_PREMIUM_PLUS_NACIONAL, ...PLANOS_EDITORA];

/** Desconto na impressão de livros para quem tem assinatura paga ativa (qualquer plano, do mais barato ao mais caro). */
export const DESCONTO_IMPRESSAO_ASSINANTE_PERCENTUAL = 10;

/** Plano pago = qualquer plano de TODOS_PLANOS que não seja o Iniciante (o "Autor de Editora" não é plano: não tem login). */
export function descontoImpressaoPercentual(plano: string | null | undefined, status: string | null | undefined): number {
  if (!plano || plano === "Iniciante" || status !== "ativo") return 0;
  return TODOS_PLANOS.includes(plano) ? DESCONTO_IMPRESSAO_ASSINANTE_PERCENTUAL : 0;
}

// A Editora Premium vende os livros da própria editora (a venda cai na conta dela, que repassa aos autores por fora da plataforma).
// A Editora Parceira e os autores cadastrados por editoras só divulgam.
export const PLANOS_COM_VENDA = ["Autor Essencial", "Autor Premium", PLANO_PREMIUM_NACIONAL, "Autor Premium+", PLANO_PREMIUM_PLUS_NACIONAL, PLANO_EDITORA_PREMIUM];

/** O plano é Premium+ (antigo) ou Premium+ Nacional: mesmos benefícios de visibilidade, grupo e comissão. */
export function ehPremiumPlusOuNacional(plano: string) {
  return plano === "Autor Premium+" || plano === PLANO_PREMIUM_PLUS_NACIONAL;
}

/** Planos que dão direito a escolher bienal, dia e horário no painel (Nacional: 4h; Premium+ Nacional: 16h). */
export const PLANOS_NACIONAIS = [PLANO_PREMIUM_NACIONAL, PLANO_PREMIUM_PLUS_NACIONAL];

export function ehPlanoNacional(plano: string) {
  return PLANOS_NACIONAIS.includes(plano);
}

/** Editora Premium: até 120 livros cadastrados (dela e dos autores dela) e 1 bienal com até 4 espaços de até 2h. */
export const LIVROS_MAX_EDITORA_PREMIUM = 120;
export const ESPACOS_MAX_EDITORA_PREMIUM = 4;

/** Planos que usam a tela de escolha de bienal (Nacionais e Editora Premium) e ocupam vagas nas agendas das bienais. */
export const PLANOS_COM_BIENAL_NACIONAL = [...PLANOS_NACIONAIS, PLANO_EDITORA_PREMIUM];

export function temBienalNacional(plano: string) {
  return PLANOS_COM_BIENAL_NACIONAL.includes(plano);
}

/** O plano é Premium (antigo) ou Premium Nacional: mesmos benefícios de visibilidade. */
export function ehPremiumOuNacional(plano: string) {
  return plano === "Autor Premium" || plano === PLANO_PREMIUM_NACIONAL;
}

export function podeVenderLivros(plano: string) {
  return PLANOS_COM_VENDA.includes(plano);
}

// Comissão da plataforma sobre cada venda de livro, por plano.
export const COMISSAO_PERCENTUAL: Record<string, number> = {
  "Autor Essencial": 25,
  "Autor Premium": 10,
  [PLANO_PREMIUM_NACIONAL]: 10,
  "Autor Premium+": 10,
  [PLANO_PREMIUM_PLUS_NACIONAL]: 10,
  [PLANO_EDITORA_PREMIUM]: 10,
};

/**
 * Valor líquido repassado ao autor numa venda: valor do(s) livro(s) já descontada
 * a comissão do plano, mais o frete (o frete não sofre desconto de comissão).
 *
 * Essa é uma ESTIMATIVA sobre o valor bruto — não desconta a tarifa da Asaas na
 * cobrança. Usada como aproximação antes do pagamento confirmar (ainda não existe
 * valor líquido real da Asaas pra essa venda). Depois que o pagamento confirma, usa
 * [[valorRepasseCentavosLiquido]] em vez disso, que reflete o valor líquido real.
 */
export function valorRepasseCentavos(plano: string, valorVendaCentavos: number, freteCentavos: number): number {
  const comissao = COMISSAO_PERCENTUAL[plano] ?? 100;
  const liquidoVenda = Math.round(valorVendaCentavos * (1 - comissao / 100));
  return liquidoVenda + freteCentavos;
}

/**
 * Mesmo cálculo de valorRepasseCentavos, mas a partir do valor líquido REAL que a
 * Asaas devolveu pra essa cobrança (já descontada a tarifa dela) — garante que a
 * comissão do plano incida sobre o que realmente entrou, não sobre o valor bruto.
 * A tarifa da Asaas é distribuída proporcionalmente entre livro e frete.
 */
export function valorRepasseCentavosLiquido(
  plano: string,
  valorVendaCentavos: number,
  freteCentavos: number,
  valorLiquidoTotalCentavos: number
): number {
  const totalBruto = valorVendaCentavos + freteCentavos;
  if (totalBruto <= 0) return 0;
  const comissao = COMISSAO_PERCENTUAL[plano] ?? 100;
  const proporcaoLiquida = valorLiquidoTotalCentavos / totalBruto;
  const vendaLiquida = Math.round(valorVendaCentavos * proporcaoLiquida);
  const freteLiquido = Math.round(freteCentavos * proporcaoLiquida);
  return Math.round(vendaLiquida * (1 - comissao / 100)) + freteLiquido;
}

// Galeria de fotos completa (categorizada) e agenda de eventos.
export const PLANOS_COM_RECURSOS_EXTRAS = ["Autor Essencial", "Autor Premium", PLANO_PREMIUM_NACIONAL, "Autor Premium+", PLANO_PREMIUM_PLUS_NACIONAL, PLANO_AUTOR_EDITORA];

export function podeUsarRecursosExtras(plano: string) {
  return PLANOS_COM_RECURSOS_EXTRAS.includes(plano);
}

// Restrições do plano Iniciante (perfil "limitado").
export const BIO_MAX_CARACTERES_INICIANTE = 300;
export const PORTFOLIO_EVENTOS_MAX_INICIANTE = 3;

// Ordem de destaque (Autores/Livros/Home) — maior primeiro.
export const PLANO_RANK: Record<string, number> = {
  [PLANO_EDITORA_PREMIUM]: 2,
  [PLANO_EDITORA_PARCEIRA]: 1,
  "Autor Premium+": 3,
  [PLANO_PREMIUM_PLUS_NACIONAL]: 3,
  "Autor Premium": 2,
  [PLANO_PREMIUM_NACIONAL]: 2,
  "Autor Essencial": 1,
  Iniciante: 0,
};

// Planos que dão destaque na home e nas listagens (autores em destaque e seus livros recentes).
export const PLANOS_COM_DESTAQUE = ["Autor Premium", PLANO_PREMIUM_NACIONAL, "Autor Premium+", PLANO_PREMIUM_PLUS_NACIONAL];

export function temDestaque(plano: string) {
  return PLANOS_COM_DESTAQUE.includes(plano);
}

export function temSeloVerificado(plano: string) {
  return ehPremiumOuNacional(plano) || ehPremiumPlusOuNacional(plano);
}

export type NivelRelatorioVendas = "nenhum" | "basico" | "detalhado";

export function relatorioVendasNivel(plano: string): NivelRelatorioVendas {
  if (ehPremiumOuNacional(plano) || ehPremiumPlusOuNacional(plano)) return "detalhado";
  if (plano === "Autor Essencial") return "basico";
  return "nenhum";
}

export type PlanoPagoSlug = "essencial" | "premium" | "premiumNacional" | "premiumPlus" | "premiumPlusNacional" | "editoraParceira" | "editoraPremium";

export const PLANOS_PAGOS: Record<
  PlanoPagoSlug,
  {
    nome: string;
    valorMensalCentavos: number;
    valorMensalAnualCentavos: number;
    /** Preço fechado do período (pagamento único): quando existe, vale no lugar de mensal x meses. */
    valorUnicoCentavos?: number;
  }
> = {
  essencial: { nome: "Autor Essencial", valorMensalCentavos: 2990, valorMensalAnualCentavos: 1990 },
  // Plano antigo: não é mais vendido (ver PLANOS_VENDIDOS); fica aqui para quem já assina.
  premium: { nome: "Autor Premium", valorMensalCentavos: 4990, valorMensalAnualCentavos: 3990 },
  // Pagamento único de R$ 1.290,90 por 12 meses (Pix à vista ou cartão em até 12x), sem renovação automática.
  // 10% de desconto no Pix e no cartão em até 6x (ver valorPlanoUnicoCentavos).
  premiumNacional: { nome: PLANO_PREMIUM_NACIONAL, valorMensalCentavos: 10758, valorMensalAnualCentavos: 10758, valorUnicoCentavos: 129090 },
  // Só vendido no ciclo anual (ver CICLOS_PLANO_PAGO) — valorMensalCentavos não é usado de
  // fato, mantido só por consistência de tipo. valorMensalAnualCentavos * 12 = R$ 900,00.
  premiumPlus: { nome: "Autor Premium+", valorMensalCentavos: 7500, valorMensalAnualCentavos: 7500 },
  // Pagamento único de R$ 1.990,90 por 12 meses (Pix à vista ou cartão em até 12x); 10% de desconto no Pix e até 6x.
  premiumPlusNacional: { nome: PLANO_PREMIUM_PLUS_NACIONAL, valorMensalCentavos: 16591, valorMensalAnualCentavos: 16591, valorUnicoCentavos: 199090 },
  // Planos de editora: pagamento único de 12 meses (R$ 1.999,00 e R$ 3.499,00), mesmas regras de parcelamento e desconto.
  editoraParceira: { nome: PLANO_EDITORA_PARCEIRA, valorMensalCentavos: 16658, valorMensalAnualCentavos: 16658, valorUnicoCentavos: 199900 },
  editoraPremium: { nome: PLANO_EDITORA_PREMIUM, valorMensalCentavos: 29158, valorMensalAnualCentavos: 29158, valorUnicoCentavos: 349900 },
};

// Premium+ é vendido só no ciclo anual — parte do valor (ver PREMIUM_PLUS_VALOR_*) é
// repassada automaticamente a um parceiro (lib/repasseParceiro.ts), o que só faz sentido
// atrelado a uma cobrança anual fixa, não a mensalidades.
export const CICLOS_PLANO_PAGO: Record<PlanoPagoSlug, CicloAssinatura[]> = {
  essencial: ["mensal", "semestral", "anual"],
  premium: ["mensal", "semestral", "anual"],
  premiumNacional: ["anual"],
  premiumPlus: ["anual"],
  premiumPlusNacional: ["anual"],
  editoraParceira: ["anual"],
  editoraPremium: ["anual"],
};

// Planos que podem ser contratados hoje (o Premium antigo só existe para quem já assina).
export const PLANOS_VENDIDOS: PlanoPagoSlug[] = ["essencial", "premiumNacional", "premiumPlusNacional", "editoraParceira", "editoraPremium"];

// Planos de pagamento único (sem renovação automática): cartão em até N parcelas ou Pix à vista.
export const PARCELAS_MAX_PLANO_UNICO: Partial<Record<PlanoPagoSlug, number>> = { premiumNacional: 12, premiumPlusNacional: 12, editoraParceira: 12, editoraPremium: 12 };

// Desconto dos planos de pagamento único: vale no Pix à vista e no cartão em até N parcelas (de N+1 em diante, valor cheio).
export const DESCONTO_PLANO_UNICO_PERCENTUAL = 10;
export const DESCONTO_PLANO_UNICO_ATE_PARCELAS = 6;

/** O pagamento único tem desconto nessa forma? Pix à vista ou cartão em até DESCONTO_PLANO_UNICO_ATE_PARCELAS parcelas. */
export function planoUnicoTemDesconto(metodo: "pix" | "cartao" | "parcelado", parcelas: number): boolean {
  return metodo === "pix" || parcelas <= DESCONTO_PLANO_UNICO_ATE_PARCELAS;
}

/** Valor total cobrado de um plano de pagamento único na forma escolhida (já com o desconto, quando vale). */
export function valorPlanoUnicoCentavos(slug: PlanoPagoSlug, metodo: "pix" | "cartao" | "parcelado", parcelas: number): number {
  const cheio = PLANOS_PAGOS[slug].valorUnicoCentavos ?? 0;
  return planoUnicoTemDesconto(metodo, metodo === "parcelado" ? parcelas : 1) ? Math.round((cheio * (100 - DESCONTO_PLANO_UNICO_PERCENTUAL)) / 100) : cheio;
}

export function ehPlanoPagamentoUnico(slug: PlanoPagoSlug): boolean {
  return slug in PARCELAS_MAX_PLANO_UNICO;
}

/** Opções de parcelas no cartão do plano: de 1 até o máximo do plano único, ou até os meses do ciclo. */
export function parcelasDisponiveisPlano(slug: PlanoPagoSlug, ciclo: CicloAssinatura): number[] {
  const max = PARCELAS_MAX_PLANO_UNICO[slug];
  return max ? Array.from({ length: max }, (_, i) => i + 1) : parcelasDisponiveis(ciclo);
}

// Do total anual do Premium+ (R$ 900,00): quanto fica na plataforma e quanto é repassado
// automaticamente via Pix pra conta de terceiro configurada pelo admin.
export const PREMIUM_PLUS_VALOR_BASE_CENTAVOS = 47880;
export const PREMIUM_PLUS_VALOR_PARCEIRO_CENTAVOS = 42120;

export type CicloAssinatura = "mensal" | "semestral" | "anual";

// OFERTA (Black Friday): desconto no Premium+ para quem paga por Pix ou cartão à vista (as duas formas que renovam
// sozinhas). O parcelado no cartão fica sem desconto. O valor com desconto vale para a assinatura
// enquanto ela estiver ativa. PARA ENCERRAR A OFERTA: troque o número abaixo por 0 e faça o deploy; quem
// já assinou com desconto continua pagando o valor que contratou.
// ENCERRADA em 03/12/2026 (valor normal: R$ 900,00). Para uma nova oferta, volte o percentual (ex.: 10) e ajuste o nome abaixo.
export const PREMIUM_PLUS_DESCONTO_PERCENTUAL = 0;
// Nome da oferta mostrado nas telas junto do desconto (só aparece enquanto o percentual for maior que 0).
export const PREMIUM_PLUS_OFERTA_NOME = "Black Friday";

export type MetodoPagamentoPlano = "pix" | "cartao" | "parcelado";

/** Desconto (%) que vale para esse plano, ciclo e forma de pagamento. */
export function descontoPlanoPercentual(slug: PlanoPagoSlug, ciclo: CicloAssinatura, metodo: MetodoPagamentoPlano): number {
  return slug === "premiumPlus" && ciclo === "anual" && (metodo === "pix" || metodo === "cartao") ? PREMIUM_PLUS_DESCONTO_PERCENTUAL : 0;
}

/** Valor total cobrado no ciclo para a forma de pagamento escolhida (já com o desconto, se houver). */
export function valorPlanoPorMetodoCentavos(slug: PlanoPagoSlug, ciclo: CicloAssinatura, metodo: MetodoPagamentoPlano): number {
  const cheio = valorCicloCentavos(PLANOS_PAGOS[slug], ciclo);
  const desconto = descontoPlanoPercentual(slug, ciclo, metodo);
  return desconto > 0 ? Math.round((cheio * (100 - desconto)) / 100) : cheio;
}

/**
 * Parte de um pagamento do Premium+ que vai para o parceiro: a mesma proporção do valor cheio
 * (R$ 421,20 de R$ 900,00 = 46,8%) aplicada ao valor que foi de fato pago. Vale para o pagamento à vista
 * com desconto, para cada parcela do cartão e para as renovações.
 */
export function valorParceiroPremiumPlusCentavos(valorPagoCentavos: number): number {
  return Math.round((valorPagoCentavos * PREMIUM_PLUS_VALOR_PARCEIRO_CENTAVOS) / (PREMIUM_PLUS_VALOR_BASE_CENTAVOS + PREMIUM_PLUS_VALOR_PARCEIRO_CENTAVOS));
}

// Repasse ao parceiro (Pix automático): Premium+ antigo = 46,8% do valor; Premium+ Nacional = 50%.
export const PREMIUM_PLUS_NACIONAL_REPASSE_PERCENTUAL = 50;
export function planoTemRepasseParceiro(plano: string) {
  return ehPremiumPlusOuNacional(plano);
}
/** Parte de um pagamento (já com desconto, de cada parcela etc.) que vai para o parceiro, conforme o plano. */
export function valorParceiroPlanoCentavos(plano: string, valorPagoCentavos: number): number {
  if (plano === PLANO_PREMIUM_PLUS_NACIONAL) return Math.round((valorPagoCentavos * PREMIUM_PLUS_NACIONAL_REPASSE_PERCENTUAL) / 100);
  if (plano === "Autor Premium+") return valorParceiroPremiumPlusCentavos(valorPagoCentavos);
  return 0;
}

export const CICLO_MESES: Record<CicloAssinatura, number> = { mensal: 1, semestral: 6, anual: 12 };

// Quantidade de parcelas que a pessoa pode escolher ao pagar parcelado no cartão — de 1 até
// o número de meses do ciclo (6 no semestral, 12 no anual). Usado tanto pra montar o
// seletor na UI quanto pra validar no servidor o valor que veio do formulário.
export function parcelasDisponiveis(ciclo: CicloAssinatura): number[] {
  return Array.from({ length: CICLO_MESES[ciclo] }, (_, i) => i + 1);
}

// Ciclos aceitos numa concessão manual de plano pelo admin (sem cobrança real por trás) —
// não inclui "mensal" porque não faz sentido conceder um plano gratuito por só um mês.
export type CicloConcessaoAdmin = "semestral" | "anual";

export function planoAdminExpiraEm(ciclo: CicloConcessaoAdmin, desde: Date = new Date()): Date {
  const expira = new Date(desde);
  expira.setMonth(expira.getMonth() + CICLO_MESES[ciclo]);
  return expira;
}

/**
 * Valor total cobrado no ciclo (antecipado, no ciclo inteiro).
 * Semestral: 10% de desconto sobre o valor mensal. Anual: valor mensal fixo promocional do plano.
 */
export function valorCicloCentavos(plano: { valorMensalCentavos: number; valorMensalAnualCentavos: number; valorUnicoCentavos?: number }, ciclo: CicloAssinatura): number {
  if (plano.valorUnicoCentavos) return plano.valorUnicoCentavos;
  const meses = CICLO_MESES[ciclo];
  if (ciclo === "anual") return plano.valorMensalAnualCentavos * meses;
  if (ciclo === "semestral") return Math.round(plano.valorMensalCentavos * meses * 0.9);
  return plano.valorMensalCentavos;
}


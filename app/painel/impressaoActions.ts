"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentAuthor, requireAuthor } from "@/lib/auth";
import { verificarTurnstile } from "@/lib/turnstile";
import { prisma } from "@/lib/db";
import {
  sendKitLinkImpressaoEmail,
  sendOrcamentoImpressaoAutorEmail,
  sendDuvidaImpressaoEmail,
  sendOrcamentoImpressaoEquipeEmail,
  sendPedidoImpressaoAutorEmail,
  sendPedidoImpressaoEquipeEmail,
} from "@/lib/email";
import { apagarArquivosPrivados, arquivoPrivadoEhPdf, tamanhoArquivoPrivado } from "@/lib/ebookStorage";
import {
  IMPRESSAO_MAX_CAPA_BYTES,
  IMPRESSAO_MAX_MIOLO_BYTES,
  IMPRESSAO_PARCELAS_MAX,
  isbnLegivel,
  normalizarIsbn,
  numeroDoPedidoImpressao,
  prefixoImpressao,
  tamanhoLegivel,
  validarEspecificacoes,
  type EspecificacoesImpressao,
} from "@/lib/impressao";
import { calcularPrecoImpressao, descontoImpressaoCentavos } from "@/lib/precoImpressao";
import { descontoImpressaoPercentual } from "@/lib/plans";
import { PASTA_PUBLICA, criarSessaoEnvioPublico, sessaoEnvioPublicoValida, type SessaoEnvioPublico } from "@/lib/impressaoPublico";
import { ESPECIFICACOES_FIXAS_KIT, kitPorId } from "@/lib/kits";
import { emailSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { linhasDoPedido, linksDoPedido } from "@/lib/impressaoPedido";
import { cotarFretePedido, descreverOpcaoFrete, type ResultadoCotacao } from "@/lib/melhorEnvio";
import { criarCobrancaContrato, criarCobrancaParcelada, criarOuBuscarCliente } from "@/lib/asaas";
import { validarCnpj, validarCpf } from "@/lib/cpf";
import { normalizarCep } from "@/lib/pacoteImpressao";

// Pedido de impressão de livro. Os PDFs já subiram direto do navegador para o armazenamento privado
// (rota /api/painel/impressao/upload); aqui o servidor confere tudo de novo, grava o pedido e avisa a
// equipe por e-mail, com os links para baixar os arquivos. Serve ao autor logado (painel) e a quem
// não tem conta (página pública /imprimir).

type Remetente = { authorId: string | null; nome: string; email: string; telefone: string | null };
type Arquivos = { pasta: string; capaNome: string; mioloNome: string };
/** Entrega escolhida na tela: CEP e, se calculou o frete, o código do serviço escolhido. */
export type EntregaPedido = { cep: string; servicoId: string };

/** Pagamento escolhido na tela: CPF ou CNPJ de quem paga (a Asaas exige) e a forma (Pix ou cartão à vista). */
export type PagamentoPedido = { documento: string; forma: "pix" | "cartao"; parcelas?: number };

/** Telefone para a Asaas: só DDD + número (10 ou 11 dígitos), sem o 55 do país; fora disso não envia. */
function telefoneParaAsaas(telefone: string): string | undefined {
  let d = telefone.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : undefined;
}

/** Valor do pedido (centavos) para o seguro da cotação; undefined se as especificações não fecham preço. */
function valorDoPedido(dados: EspecificacoesImpressao): number | undefined {
  const p = calcularPrecoImpressao(dados);
  return p.ok ? p.totalCentavos : undefined;
}

/**
 * Confere o CEP e, se a pessoa escolheu uma opção, cota de novo no servidor (o preço do navegador não vale).
 * Devolve os campos de entrega do pedido, ou um erro de CEP inválido.
 */
async function resolverEntrega(dados: EspecificacoesImpressao, entrega?: EntregaPedido): Promise<{ error: string } | { campos: { cepEntrega: string | null; freteCentavos: number | null; freteServico: string | null } }> {
  const vazio = { cepEntrega: null, freteCentavos: null, freteServico: null };
  if (!entrega || !String(entrega.cep ?? "").trim()) return { campos: vazio };
  const cep = normalizarCep(entrega.cep);
  if (!cep) return { error: "Informe o CEP de entrega com 8 números ou deixe o campo em branco." };
  if (!entrega.servicoId) return { campos: { ...vazio, cepEntrega: cep } };
  const r = await cotarFretePedido(dados, cep, valorDoPedido(dados));
  const o = r.ok ? r.opcoes.find((x) => x.id === entrega.servicoId) : undefined;
  return { campos: { cepEntrega: cep, freteCentavos: o?.centavos ?? null, freteServico: o ? descreverOpcaoFrete(o) : null } };
}

function limparEspecificacoes(especificacoes: EspecificacoesImpressao): EspecificacoesImpressao {
  const temIsbn = !!especificacoes.temIsbn;
  return {
    ...especificacoes,
    titulo: String(especificacoes.titulo ?? "").trim(),
    observacoes: String(especificacoes.observacoes ?? "").trim(),
    paginas: Number(especificacoes.paginas),
    tiragem: Number(especificacoes.tiragem),
    temIsbn,
    isbn: temIsbn ? normalizarIsbn(especificacoes.isbn) : "",
    orelhas: !!especificacoes.orelhas,
  };
}

/** Confere os arquivos enviados, grava o pedido e avisa a equipe e o solicitante. `dono` é a pasta do envio: id do autor ou "publico". */
async function registrarPedido(
  remetente: Remetente,
  dono: string,
  dados: EspecificacoesImpressao,
  arquivos: Arquivos,
  kit?: { id: string; nome: string; numero: number },
  entrega?: EntregaPedido,
  pagamento?: PagamentoPedido
): Promise<{ error?: string; numero?: string; pagamentoUrl?: string }> {
  const capaPath = `${prefixoImpressao(dono, arquivos.pasta)}capa.pdf`;
  const mioloPath = `${prefixoImpressao(dono, arquivos.pasta)}miolo.pdf`;

  // Envio repetido (duplo clique, recarregou a página): devolve o pedido que já existe, e o link de pagamento se ainda estiver em aberto.
  const jaExiste = await prisma.pedidoImpressao.findFirst({ where: { capaPath }, select: { numero: true, pagamentoStatus: true, asaasInvoiceUrl: true } });
  if (jaExiste) return { numero: numeroDoPedidoImpressao(jaExiste.numero), pagamentoUrl: jaExiste.pagamentoStatus === "aguardando" ? (jaExiste.asaasInvoiceUrl ?? undefined) : undefined };

  let capaBytes: number | null;
  let mioloBytes: number | null;
  try {
    [capaBytes, mioloBytes] = await Promise.all([tamanhoArquivoPrivado(capaPath), tamanhoArquivoPrivado(mioloPath)]);
    if (!capaBytes || !mioloBytes) return { error: "Não encontramos os arquivos enviados. Envie a capa e o miolo novamente." };
    if (capaBytes > IMPRESSAO_MAX_CAPA_BYTES || mioloBytes > IMPRESSAO_MAX_MIOLO_BYTES) {
      await apagarArquivosPrivados([capaPath, mioloPath]).catch(() => undefined);
      return { error: "Um dos arquivos passa do tamanho permitido." };
    }
    const [capaOk, mioloOk] = await Promise.all([arquivoPrivadoEhPdf(capaPath), arquivoPrivadoEhPdf(mioloPath)]);
    if (!capaOk || !mioloOk) {
      await apagarArquivosPrivados([capaPath, mioloPath]).catch(() => undefined);
      return { error: "A capa e o miolo precisam ser arquivos PDF. Envie novamente." };
    }
  } catch (err) {
    console.error("[impressao] Falha ao conferir os arquivos enviados:", err);
    return { error: "Não foi possível conferir os arquivos enviados. Tente de novo em instantes." };
  }

  const resolvida = kit ? { campos: { cepEntrega: null, freteCentavos: null, freteServico: null } } : await resolverEntrega(dados, entrega);
  if ("error" in resolvida) return { error: resolvida.error };

  // Pedido avulso (não é de kit): o valor é cobrado aqui, então CEP e frete escolhido, documento de quem paga e preço fechado são obrigatórios.
  let cobranca: { documento: string; forma: "pix" | "cartao"; parcelas: number; total: number; tokenPagina: string } | null = null;
  if (!kit) {
    if (!pagamento || (pagamento.forma !== "pix" && pagamento.forma !== "cartao")) return { error: "Escolha a forma de pagamento: Pix ou cartão." };
    const documento = String(pagamento.documento ?? "").replace(/\D/g, "");
    if (!(documento.length === 11 ? validarCpf(documento) : documento.length === 14 ? validarCnpj(documento) : false)) return { error: "Informe um CPF ou CNPJ válido para o pagamento." };
    const preco = calcularPrecoImpressao(dados);
    if (!preco.ok) return { error: "Não foi possível calcular o valor do pedido. Confira as especificações do livro." };
    const frete = resolvida.campos.freteCentavos;
    if (frete == null) return { error: "Informe o CEP de entrega, clique em Calcular frete e escolha uma opção para continuar." };
    // Cartão em até 3x sem juros; Pix é sempre à vista.
    const parcelas = pagamento.forma === "cartao" ? Number(pagamento.parcelas ?? 1) : 1;
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > IMPRESSAO_PARCELAS_MAX) return { error: `Escolha de 1 a ${IMPRESSAO_PARCELAS_MAX} parcelas no cartão.` };
    // Autor logado com assinatura paga: desconto sobre o valor dos livros (calculado aqui, pelo plano no banco; o frete não entra).
    let desconto = 0;
    if (remetente.authorId) {
      const dono = await prisma.author.findUnique({ where: { id: remetente.authorId }, select: { plano: true, status: true } });
      desconto = descontoImpressaoCentavos(preco.totalCentavos, descontoImpressaoPercentual(dono?.plano, dono?.status));
    }
    cobranca = { documento, forma: pagamento.forma, parcelas, total: preco.totalCentavos - desconto + frete, tokenPagina: crypto.randomBytes(24).toString("base64url") };
  }

  const token = crypto.randomBytes(32).toString("hex");
  const nomeSeguro = (nome: string, padrao: string) => (String(nome ?? "").trim() || padrao).slice(0, 200);

  let pedido;
  try {
    pedido = await prisma.pedidoImpressao.create({
    data: {
      authorId: remetente.authorId,
      pedidoKitId: kit?.id ?? null,
      contatoNome: remetente.authorId ? null : remetente.nome,
      contatoEmail: remetente.authorId ? null : remetente.email,
      contatoTelefone: remetente.authorId ? null : remetente.telefone,
      titulo: dados.titulo,
      formato: dados.formato,
      paginas: dados.paginas,
      tiragem: dados.tiragem,
      temIsbn: dados.temIsbn,
      isbn: dados.temIsbn ? dados.isbn : null,
      mioloCor: dados.mioloCor,
      mioloPapel: dados.mioloPapel,
      encadernacao: dados.encadernacao,
      capaPapel: dados.capaPapel,
      capaCor: dados.capaCor,
      laminacao: dados.laminacao,
      orelhas: dados.orelhas,
      acabamentos: [],
      observacoes: dados.observacoes || null,
      ...resolvida.campos,
      ...(cobranca ? { pagamentoStatus: "aguardando", formaPagamento: cobranca.forma, parcelas: cobranca.parcelas, valorCentavos: cobranca.total, token: cobranca.tokenPagina } : {}),
      capaPath,
      capaNome: nomeSeguro(arquivos.capaNome, "capa.pdf"),
      capaBytes,
      mioloPath,
      mioloNome: nomeSeguro(arquivos.mioloNome, "miolo.pdf"),
      mioloBytes,
      tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
    },
    });
  } catch (err) {
    // Kit com pedido de impressão já criado (dois envios ao mesmo tempo): a restrição única do banco barra o segundo.
    if (kit && typeof err === "object" && err && (err as { code?: string }).code === "P2002") {
      return { error: "Este kit já tem um pedido de impressão enviado." };
    }
    throw err;
  }

  const numeroTexto = numeroDoPedidoImpressao(pedido.numero);

  // Pedido avulso: cria a cobrança na Asaas e devolve o link de pagamento. A equipe só é avisada quando o pagamento for confirmado.
  if (cobranca) {
    const desfazer = async (mensagem: string) => {
      await prisma.pedidoImpressao.delete({ where: { id: pedido.id } }).catch(() => undefined);
      return { error: mensagem };
    };
    const customerId = await criarOuBuscarCliente({ nome: remetente.nome, cpf: cobranca.documento, email: remetente.email, telefone: telefoneParaAsaas(remetente.telefone ?? "") });
    if (!customerId) return desfazer("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
    const base = {
      customerId,
      valueCentavos: cobranca.total,
      billingType: cobranca.forma === "pix" ? ("PIX" as const) : ("CREDIT_CARD" as const),
      description: `Impressão de livro ${numeroTexto} - ${dados.titulo}`.slice(0, 500),
      externalReference: `impressao-${pedido.id}`,
    };
    const successUrl = `${siteUrl}/imprimir/obrigado?i=${cobranca.tokenPagina}`;
    // Cartão parcelado (2x ou 3x): a Asaas divide o total; cada parcela chega como um pagamento. Senão, cobrança única (Pix ou à vista).
    const parcelado = { customerId, totalValueCentavos: cobranca.total, installmentCount: cobranca.parcelas, description: base.description, externalReference: base.externalReference };
    let cob: { id: string; invoiceUrl: string; installment?: string } | null =
      cobranca.parcelas > 1 ? await criarCobrancaParcelada({ ...parcelado, successUrl }) : await criarCobrancaContrato({ ...base, successUrl });
    // Se a Asaas recusar o endereço de retorno, cria sem ele.
    if (!cob) cob = cobranca.parcelas > 1 ? await criarCobrancaParcelada(parcelado) : await criarCobrancaContrato({ ...base, successUrl: "" });
    if (!cob) return desfazer("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
    await prisma.pedidoImpressao.update({ where: { id: pedido.id }, data: { asaasPaymentId: cob.id, asaasInstallmentId: cob.installment ?? null, asaasInvoiceUrl: cob.invoiceUrl } });
    return { numero: numeroTexto, pagamentoUrl: cob.invoiceUrl };
  }

  const linhas = linhasDoPedido(pedido, kit);
  const links = linksDoPedido(token);

  try {
    await sendPedidoImpressaoEquipeEmail({
      numeroTexto,
      autorNome: remetente.authorId ? remetente.nome : `${remetente.nome} (sem cadastro na plataforma)`,
      autorEmail: remetente.email,
      autorTelefone: remetente.telefone,
      especificacoes: linhas,
      observacoes: pedido.observacoes,
      capa: { nome: pedido.capaNome, tamanho: tamanhoLegivel(pedido.capaBytes), url: links.capa },
      miolo: { nome: pedido.mioloNome, tamanho: tamanhoLegivel(pedido.mioloBytes), url: links.miolo },
    });
  } catch (err) {
    // Sem o aviso a equipe não saberia do pedido: desfaz e deixa tentar de novo (os arquivos ficam).
    console.error("[impressao] Falha ao avisar a equipe do pedido", numeroTexto, err);
    await prisma.pedidoImpressao.delete({ where: { id: pedido.id } }).catch(() => undefined);
    return { error: "Não foi possível enviar o pedido agora. Tente de novo em instantes." };
  }

  await sendPedidoImpressaoAutorEmail(remetente.email, { numeroTexto, autorNome: remetente.nome, especificacoes: linhas }).catch((err) =>
    console.error("[impressao] Falha ao enviar a confirmação do pedido:", err)
  );

  return { numero: numeroTexto };
}

export async function enviarPedidoImpressao(especificacoes: EspecificacoesImpressao, arquivos: Arquivos, entrega?: EntregaPedido, pagamento?: PagamentoPedido): Promise<{ error?: string; numero?: string; pagamentoUrl?: string }> {
  const author = await requireAuthor();
  if (author.status !== "ativo") return { error: "Sua conta precisa estar ativa para pedir impressão." };

  const permitido = await checkRateLimit(`impressao-pedido:${author.id}`, 6, 60);
  if (!permitido) return { error: "Muitos pedidos em pouco tempo. Aguarde alguns minutos." };

  const dados = limparEspecificacoes(especificacoes);
  const erro = validarEspecificacoes(dados);
  if (erro) return { error: erro };

  if (!/^[a-f0-9]{32}$/.test(arquivos.pasta)) return { error: "Envio inválido. Escolha os arquivos novamente." };

  const r = await registrarPedido({ authorId: author.id, nome: author.nome, email: author.email, telefone: null }, author.id, dados, arquivos, undefined, entrega, pagamento);
  if (r.numero) revalidatePath("/painel");
  return r;
}

type ContatoPublico = { nome: string; email: string; telefone: string };

/** Confere nome, e-mail e telefone de quem pede sem ter conta. Devolve a mensagem do problema, ou null. */
function validarContato(c: ContatoPublico): string | null {
  const nome = String(c.nome ?? "").trim();
  const email = String(c.email ?? "").trim();
  const telefone = String(c.telefone ?? "").trim();
  if (nome.length < 2 || nome.length > 120) return "Informe o seu nome.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Informe um e-mail válido.";
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13 || telefone.length > 30) return "Informe um telefone com DDD.";
  return null;
}

/**
 * Página pública /imprimir, passo 1: confere o anti-robô e entrega a "sessão de envio" (pasta
 * assinada e com validade) que libera o upload dos PDFs. Quem já tem conta não precisa disto.
 */
export async function iniciarEnvioImpressaoPublico(turnstileToken: string | null): Promise<{ error?: string; sessao?: SessaoEnvioPublico }> {
  if (!(await verificarTurnstile(turnstileToken))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }
  const permitido = await checkRateLimit(`impressao-sessao-ip:${await getClientIp()}`, 10, 60);
  if (!permitido) return { error: "Muitos envios em pouco tempo. Aguarde um pouco e tente de novo." };
  return { sessao: criarSessaoEnvioPublico() };
}

/** Página pública /imprimir, passo 2: cria o pedido com os arquivos já enviados, para quem não tem conta. */
export async function enviarPedidoImpressaoPublico(
  especificacoes: EspecificacoesImpressao,
  contato: ContatoPublico,
  arquivos: { sessao: SessaoEnvioPublico; capaNome: string; mioloNome: string },
  entrega?: EntregaPedido,
  pagamento?: PagamentoPedido
): Promise<{ error?: string; numero?: string; pagamentoUrl?: string }> {
  if (!sessaoEnvioPublicoValida(arquivos.sessao)) return { error: "O envio expirou. Recarregue a página e envie os arquivos de novo." };

  const erroContato = validarContato(contato);
  if (erroContato) return { error: erroContato };

  const email = String(contato.email).trim();
  const permitido =
    (await checkRateLimit(`impressao-pedido-ip:${await getClientIp()}`, 6, 60)) &&
    (await checkRateLimit(`impressao-pedido-email:${email.toLowerCase()}`, 4, 24 * 60));
  if (!permitido) return { error: "Muitos pedidos em pouco tempo. Aguarde um pouco e tente de novo." };

  const dados = limparEspecificacoes(especificacoes);
  const erro = validarEspecificacoes(dados);
  if (erro) return { error: erro };

  return registrarPedido(
    { authorId: null, nome: String(contato.nome).trim(), email, telefone: String(contato.telefone).trim() },
    PASTA_PUBLICA,
    dados,
    { pasta: arquivos.sessao.pasta, capaNome: arquivos.capaNome, mioloNome: arquivos.mioloNome },
    undefined,
    entrega,
    pagamento
  );
}

/**
 * Calcula o frete do pedido (Melhor Envio) para o CEP informado. Serve ao painel e à página pública /imprimir.
 * Só aparece o que falta: se o token ou o CEP da gráfica não estiverem configurados, devolve "indisponível" e o pedido
 * segue com "frete a confirmar".
 */
export async function cotarFreteImpressao(especificacoes: EspecificacoesImpressao, cep: string): Promise<ResultadoCotacao> {
  const permitido = await checkRateLimit(`impressao-frete-ip:${await getClientIp()}`, 20, 10);
  if (!permitido) return { ok: false, motivo: "falha", mensagem: "Muitos cálculos em pouco tempo. Aguarde alguns minutos." };
  const dados = limparEspecificacoes(especificacoes);
  return cotarFretePedido(dados, cep, valorDoPedido(dados));
}


/**
 * "Receber esse orçamento em meu e-mail": o autor informa os contatos e a equipe recebe a
 * configuração que ele montou na tela, sem arquivos e sem criar pedido.
 */
/**
 * Formulário "Ficou com dúvidas?" da página de impressão: manda a pergunta para o comercial. Atende o autor logado e quem não
 * tem conta (este passa pelo anti-robô); há limite por pessoa para ninguém lotar a caixa.
 */
export async function enviarDuvidaImpressao(
  contato: { nome: string; email: string; whatsapp: string; duvida: string },
  turnstileToken?: string | null
): Promise<{ error?: string; ok?: boolean }> {
  const author = await getCurrentAuthor();

  const nome = String(contato.nome ?? "").trim();
  const email = String(contato.email ?? "").trim();
  const whatsapp = String(contato.whatsapp ?? "").trim();
  const duvida = String(contato.duvida ?? "").trim();
  if (nome.length < 2 || nome.length > 120) return { error: "Informe o seu nome." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Informe um e-mail válido." };
  const digitos = whatsapp.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13 || whatsapp.length > 30) return { error: "Informe um WhatsApp com DDD." };
  if (duvida.length < 5) return { error: "Escreva a sua dúvida." };
  if (duvida.length > 2000) return { error: "A dúvida passa de 2000 caracteres. Resuma um pouco." };

  if (!author && !(await verificarTurnstile(turnstileToken ?? null))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }
  const chaveLimite = author ? `impressao-duvida:${author.id}` : `impressao-duvida-ip:${await getClientIp()}`;
  const permitido = (await checkRateLimit(chaveLimite, 5, 60)) && (await checkRateLimit(`impressao-duvida-email:${email.toLowerCase()}`, 5, 24 * 60));
  if (!permitido) return { error: "Muitas mensagens em pouco tempo. Aguarde um pouco e tente de novo." };

  try {
    await sendDuvidaImpressaoEmail({ nome, email, whatsapp, duvida });
  } catch (err) {
    console.error("[impressao] Falha ao enviar a dúvida:", err);
    return { error: "Não foi possível enviar agora. Tente de novo em instantes." };
  }
  return { ok: true };
}

export async function solicitarOrcamentoImpressao(
  contato: { nome: string; email: string; telefone: string; projeto: string },
  especificacoes: Partial<EspecificacoesImpressao>,
  turnstileToken?: string | null
): Promise<{ error?: string; ok?: boolean }> {
  // Também atende a página pública /imprimir (sem cadastro): aí vale o anti-robô e o limite por IP.
  const author = await getCurrentAuthor();

  const nome = String(contato.nome ?? "").trim();
  const email = String(contato.email ?? "").trim();
  const telefone = String(contato.telefone ?? "").trim();
  const projeto = String(contato.projeto ?? "").trim();
  if (nome.length < 2 || nome.length > 120) return { error: "Informe o seu nome." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Informe um e-mail válido." };
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13 || telefone.length > 30) return { error: "Informe um telefone com DDD." };
  if (projeto.length < 2 || projeto.length > 200) return { error: "Informe o nome do projeto." };

  if (!author && !(await verificarTurnstile(turnstileToken ?? null))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }
  const chaveLimite = author ? `impressao-orcamento:${author.id}` : `impressao-orcamento-ip:${await getClientIp()}`;
  const permitido =
    (await checkRateLimit(chaveLimite, 5, 60)) && (await checkRateLimit(`impressao-orcamento-email:${email.toLowerCase()}`, 3, 24 * 60));
  if (!permitido) return { error: "Muitos pedidos em pouco tempo. Aguarde um pouco e tente de novo." };

  const texto = (v: unknown, padrao = "A definir") => String(v ?? "").trim().slice(0, 200) || padrao;
  const numero = (v: unknown, sufixo = "") => (Number(v) > 0 ? `${Math.floor(Number(v))}${sufixo}` : "A definir");
  const e = especificacoes ?? {};
  const linhas: Array<[string, string]> = [
    ["Título do livro", texto(e.titulo)],
    ["Formato", texto(e.formato)],
    ["Número de páginas", numero(e.paginas)],
    ["Tiragem", numero(e.tiragem, " exemplares")],
    ["ISBN", e.temIsbn ? isbnLegivel(String(e.isbn ?? "")) || "Tem, número não informado" : "O livro não tem ISBN"],
    ["Miolo: impressão", texto(e.mioloCor)],
    ["Miolo: papel", texto(e.mioloPapel)],
    ["Encadernação", texto(e.encadernacao)],
    ["Capa: papel", texto(e.capaPapel)],
    ["Capa: impressão", texto(e.capaCor)],
    ["Capa: laminação", texto(e.laminacao)],
    ["Capa: orelhas", e.orelhas ? "Sim" : "Não"],
  ];
  const observacoes = String(e.observacoes ?? "").trim().slice(0, 2000);
  if (observacoes) linhas.push(["Observações", observacoes]);

  // O valor estimado é sempre calculado aqui, no servidor, a partir da configuração: nunca vem pronto do navegador.
  const preco = calcularPrecoImpressao({
    formato: String(e.formato ?? ""),
    paginas: Number(e.paginas) || 0,
    tiragem: Number(e.tiragem) || 0,
    mioloCor: String(e.mioloCor ?? ""),
    mioloPapel: String(e.mioloPapel ?? ""),
    encadernacao: String(e.encadernacao ?? ""),
    capaPapel: String(e.capaPapel ?? ""),
    capaCor: String(e.capaCor ?? ""),
    laminacao: String(e.laminacao || "Fosca"),
    orelhas: !!e.orelhas,
  });

  try {
    await sendOrcamentoImpressaoEquipeEmail({ nome, email, telefone, projeto, especificacoes: linhas, preco });
  } catch (err) {
    console.error("[impressao] Falha ao enviar o pedido de orçamento:", err);
    return { error: "Não foi possível enviar agora. Tente de novo em instantes." };
  }
  await sendOrcamentoImpressaoAutorEmail(email, { nome, projeto, especificacoes: linhas, preco }).catch((err) =>
    console.error("[impressao] Falha ao enviar a confirmação do orçamento:", err)
  );
  return { ok: true };
}

// ── Impressão do livro de um kit da Bienal (link enviado ao comprador) ─────────────────────────────

/** Confere o link do kit: o código existe, o kit foi pago e ainda não tem pedido de impressão. */
async function carregarKitParaImpressao(kitToken: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(String(kitToken ?? ""))) return { error: "Link inválido." } as const;
  const pedido = await prisma.pedidoKit.findUnique({ where: { token: kitToken }, include: { impressao: { select: { numero: true } } } });
  const kit = pedido ? kitPorId(pedido.kit) : null;
  if (!pedido || !kit) return { error: "Link inválido." } as const;
  if (pedido.status !== "pago") return { error: "O pagamento deste kit ainda não foi confirmado." } as const;
  if (pedido.impressao) return { error: `Este kit já tem o pedido de impressão ${numeroDoPedidoImpressao(pedido.impressao.numero)} enviado.` } as const;
  return { pedido, kit } as const;
}

/** Kit, passo 1: libera o envio dos PDFs (o código secreto do kit faz o papel do anti-robô). */
export async function iniciarEnvioImpressaoKit(kitToken: string): Promise<{ error?: string; sessao?: SessaoEnvioPublico }> {
  const carregado = await carregarKitParaImpressao(kitToken);
  if ("error" in carregado) return { error: carregado.error };
  const permitido = await checkRateLimit(`impressao-sessao-kit:${carregado.pedido.id}`, 10, 60);
  if (!permitido) return { error: "Muitos envios em pouco tempo. Aguarde um pouco e tente de novo." };
  return { sessao: criarSessaoEnvioPublico() };
}

/**
 * Kit, passo 2: cria o pedido de impressão. As características (formato, papéis, encadernação, capa e
 * número de cópias) vêm do kit, no servidor; do comprador só entram o título, o ISBN, as observações e
 * o número de páginas, que não pode passar do limite do kit.
 */
export async function enviarPedidoImpressaoKit(
  kitToken: string,
  campos: { titulo: string; temIsbn: boolean; isbn: string; observacoes: string; paginas: number },
  arquivos: { sessao: SessaoEnvioPublico; capaNome: string; mioloNome: string }
): Promise<{ error?: string; numero?: string; pagamentoUrl?: string }> {
  if (!sessaoEnvioPublicoValida(arquivos.sessao)) return { error: "O envio expirou. Recarregue a página e envie os arquivos de novo." };
  const carregado = await carregarKitParaImpressao(kitToken);
  if ("error" in carregado) return { error: carregado.error };
  const { pedido: kitPedido, kit } = carregado;

  const permitido = await checkRateLimit(`impressao-pedido-kit:${kitPedido.id}`, 6, 60);
  if (!permitido) return { error: "Muitos pedidos em pouco tempo. Aguarde alguns minutos." };

  const paginas = Number(campos.paginas);
  if (!Number.isInteger(paginas) || paginas < 1) return { error: "Informe o número de páginas do miolo." };
  if (paginas > kit.paginasMax) return { error: `O ${kit.nome} inclui livros de até ${kit.paginasMax} páginas. O seu miolo tem ${paginas}.` };

  const dados = limparEspecificacoes({
    ...ESPECIFICACOES_FIXAS_KIT,
    titulo: campos.titulo,
    paginas,
    tiragem: kit.copias,
    temIsbn: campos.temIsbn,
    isbn: campos.isbn,
    observacoes: campos.observacoes,
  });
  const erro = validarEspecificacoes(dados);
  if (erro) return { error: erro };

  const r = await registrarPedido(
    { authorId: null, nome: kitPedido.nome, email: kitPedido.email, telefone: kitPedido.telefone },
    PASTA_PUBLICA,
    dados,
    { pasta: arquivos.sessao.pasta, capaNome: arquivos.capaNome, mioloNome: arquivos.mioloNome },
    { id: kitPedido.id, nome: kit.nome, numero: kitPedido.numero }
  );
  if (r.numero) revalidatePath("/admin");
  return r;
}

/**
 * "Comprei um kit" (página /imprimir): reenvia ao e-mail da compra o link para enviar o livro. A resposta
 * é sempre a mesma, exista ou não kit pago com esse e-mail, para ninguém descobrir quem comprou.
 */
export async function reenviarLinkKit(emailInformado: string, turnstileToken: string | null): Promise<{ error?: string; ok?: boolean }> {
  const email = emailSchema.safeParse(String(emailInformado ?? "").trim().slice(0, 160));
  if (!email.success) return { error: "Informe um e-mail válido." };
  if (!(await verificarTurnstile(turnstileToken))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }
  const permitido =
    (await checkRateLimit(`kit-link-ip:${await getClientIp()}`, 6, 60)) && (await checkRateLimit(`kit-link-email:${(email.data as string).toLowerCase()}`, 3, 60));
  if (!permitido) return { error: "Muitos pedidos em pouco tempo. Aguarde um pouco e tente de novo." };

  const kits = await prisma.pedidoKit.findMany({
    where: { email: { equals: email.data as string, mode: "insensitive" }, status: "pago", impressao: null },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  if (kits.length > 0) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
    await sendKitLinkImpressaoEmail(
      email.data as string,
      kits[0].nome,
      kits.flatMap((k) => {
        const kit = kitPorId(k.kit);
        return kit ? [{ kitNome: kit.nome, numero: k.numero, url: `${siteUrl}/kit/imprimir?pedido=${k.token}` }] : [];
      })
    ).catch((err) => console.error("[kit] Falha ao reenviar o link de impressão:", err));
  }
  return { ok: true };
}

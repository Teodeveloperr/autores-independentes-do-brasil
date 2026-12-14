"use server";

import crypto from "node:crypto";
import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { criarCobrancaContrato, criarOuBuscarCliente } from "@/lib/asaas";
import { validarCpf } from "@/lib/cpf";
import { lerArquivoPrivado, tamanhoArquivoPrivado } from "@/lib/ebookStorage";
import { criarSessaoEnvioPublico, sessaoEnvioPublicoValida, type SessaoEnvioPublico } from "@/lib/impressaoPublico";
import {
  PREMIO_NACIONAL_DECLARACOES_VERSAO,
  PREMIO_NACIONAL_VALOR_CENTAVOS,
  avaliarContagemPremioNacional,
  caminhoManuscritoPremioNacional,
  extensaoDoManuscrito,
  situacaoInscricoesPremioNacional,
  validarDadosPremioNacional,
  validarDeclaracoesPremioNacional,
  validarManuscrito,
  type DadosInscricaoPremioNacional,
  type DeclaracoesPremioNacional,
  type FormaPagamentoPremioNacional,
} from "@/lib/premioNacional";
import { lerManuscrito } from "@/lib/premioNacionalTexto";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { verificarTurnstile } from "@/lib/turnstile";

const MENSAGEM_FORA_DO_PRAZO = "As inscrições do Prêmio de Literatura Nacional Independente não estão abertas no momento.";

/** Passo 1: confere o prazo e o anti-robô e entrega a pasta de envio assinada e com validade. */
export async function iniciarEnvioPremioNacional(turnstileToken: string | null): Promise<{ error?: string; sessao?: SessaoEnvioPublico }> {
  if (situacaoInscricoesPremioNacional() !== "abertas") return { error: MENSAGEM_FORA_DO_PRAZO };
  if (!(await verificarTurnstile(turnstileToken))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo." };
  }
  const permitido = await checkRateLimit(`premio-nacional-sessao-ip:${await getClientIp()}`, 10, 60);
  if (!permitido) return { error: "Muitos envios em pouco tempo. Aguarde um pouco e tente de novo." };
  return { sessao: criarSessaoEnvioPublico() };
}

/**
 * Passo 2: com o manuscrito já enviado, confere tudo (dados, declarações, arquivo e contagem de caracteres) e guarda a inscrição como
 * "aguardando pagamento"; devolve o link de pagamento da Asaas (Pix ou cartão à vista). A organização só recebe o e-mail quando o
 * webhook confirmar o pagamento (lib/premioNacionalPagamento.ts).
 */
export async function enviarInscricaoPremioNacional(
  dados: DadosInscricaoPremioNacional,
  declaracoes: DeclaracoesPremioNacional,
  sessao: SessaoEnvioPublico,
  manuscritoNome: string,
  pagamento: { forma: FormaPagamentoPremioNacional; cpf?: string }
): Promise<{ error?: string; ok?: boolean; pagamentoUrl?: string }> {
  if (situacaoInscricoesPremioNacional() !== "abertas") return { error: MENSAGEM_FORA_DO_PRAZO };
  if (!sessaoEnvioPublicoValida(sessao)) return { error: "O envio expirou. Recarregue a página e envie o manuscrito de novo." };

  if (pagamento?.forma !== "pix" && pagamento?.forma !== "cartao") return { error: "Escolha a forma de pagamento." };
  const forma: FormaPagamentoPremioNacional = pagamento.forma;

  const erroDados = validarDadosPremioNacional(dados);
  if (erroDados) return { error: erroDados };
  const erroDeclaracoes = validarDeclaracoesPremioNacional(declaracoes, !!dados.coautoria);
  if (erroDeclaracoes) return { error: erroDeclaracoes };

  const cpf = String(pagamento.cpf ?? "").replace(/\D/g, "");
  if (!validarCpf(cpf)) return { error: "Informe um CPF válido para o pagamento." };

  const email = String(dados.email).trim();
  const ip = await getClientIp();
  const permitido =
    (await checkRateLimit(`premio-nacional-inscricao-ip:${ip}`, 8, 60)) &&
    (await checkRateLimit(`premio-nacional-inscricao-email:${email.toLowerCase()}`, 6, 24 * 60));
  if (!permitido) return { error: "Muitas inscrições em pouco tempo. Aguarde um pouco e tente de novo." };

  const ext = extensaoDoManuscrito(String(manuscritoNome ?? ""));
  if (!ext || (ext !== "pdf" && ext !== "docx")) return { error: "Manuscrito: formato não aceito (PDF ou DOCX)." };
  const caminho = caminhoManuscritoPremioNacional(sessao.pasta, ext);
  const bytes = await tamanhoArquivoPrivado(caminho);
  if (bytes == null) return { error: "Manuscrito: o envio não chegou completo. Envie de novo." };
  const erroArquivo = validarManuscrito(manuscritoNome, bytes);
  if (erroArquivo) return { error: erroArquivo };

  // Lê o arquivo no servidor: confere a extensão (6.6 do edital) ANTES do pagamento e guarda o SHA-256 como prova do que foi recebido.
  const conteudo = await lerArquivoPrivado(caminho);
  if (!conteudo) return { error: "Manuscrito: não conseguimos ler o arquivo enviado. Envie de novo." };
  const leitura = await lerManuscrito(conteudo, ext);
  const contagem = avaliarContagemPremioNacional(leitura.caracteres, leitura.aproximada);
  if (contagem.situacao === "recusar") return { error: contagem.mensagem };

  const limpo = {
    nome: dados.nome.trim(),
    nomeArtistico: dados.nomeArtistico.trim(),
    email,
    telefone: dados.telefone.trim().slice(0, 30),
    cidade: dados.cidade.trim(),
    uf: dados.uf,
    titulo: dados.titulo.trim(),
    genero: dados.genero,
    sinopse: dados.sinopse.trim(),
    biografia: dados.biografia.trim(),
    coautoria: !!dados.coautoria,
    coautores: dados.coautoria ? dados.coautores.trim() : null,
  };
  const registro = {
    ...limpo,
    pasta: sessao.pasta,
    manuscritoNome: manuscritoNome.slice(0, 200),
    manuscritoBytes: bytes,
    manuscritoSha256: leitura.sha256,
    caracteres: leitura.caracteres,
    conferirManual: contagem.situacao === "conferir",
    conferirMotivo: contagem.situacao === "conferir" ? contagem.motivo : null,
    aceites: {
      versaoDoTexto: PREMIO_NACIONAL_DECLARACOES_VERSAO,
      autoriaIneditismo: true,
      autorizacaoCoautores: limpo.coautoria ? true : null,
      regulamento: true,
      dados: true,
      ip,
      aceitoEm: new Date().toISOString(),
    },
  };

  return iniciarPagamento(registro, cpf, forma);
}

/** Telefone para a Asaas: só DDD + número (10 ou 11 dígitos), sem o 55 do país; fora disso não envia. */
function telefoneParaAsaas(telefone: string): string | undefined {
  let d = telefone.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : undefined;
}

type RegistroInscricao = Omit<Prisma.InscricaoPremioNacionalUncheckedCreateInput, "formaPagamento" | "pagamentoStatus" | "token" | "valorCentavos">;

/** Cria a inscrição "aguardando pagamento" e a cobrança (Pix ou cartão à vista) na Asaas; devolve a página de pagamento. */
async function iniciarPagamento(registro: RegistroInscricao, cpf: string, forma: FormaPagamentoPremioNacional): Promise<{ error?: string; ok?: boolean; pagamentoUrl?: string }> {
  const token = crypto.randomBytes(24).toString("base64url");
  let inscricao;
  try {
    inscricao = await prisma.inscricaoPremioNacional.create({
      data: { ...registro, formaPagamento: forma, pagamentoStatus: "aguardando", token, valorCentavos: PREMIO_NACIONAL_VALOR_CENTAVOS },
    });
  } catch (err) {
    console.error("[premio-nacional] Falha ao criar a inscrição para pagamento:", err);
    return { error: "Esta inscrição já foi iniciada. Se a página de pagamento não abriu, recarregue a página e envie de novo." };
  }

  const desfazer = async (mensagem: string) => {
    await prisma.inscricaoPremioNacional.delete({ where: { id: inscricao.id } }).catch(() => undefined);
    return { error: mensagem };
  };

  const customerId = await criarOuBuscarCliente({ nome: inscricao.nome, cpf, email: inscricao.email, telefone: telefoneParaAsaas(inscricao.telefone) });
  if (!customerId) return desfazer("Não foi possível iniciar o pagamento. Tente novamente em instantes.");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const successUrl = `${siteUrl}/premio-nacional/obrigado?i=${token}`;
  const base = {
    customerId,
    valueCentavos: PREMIO_NACIONAL_VALOR_CENTAVOS,
    billingType: forma === "pix" ? ("PIX" as const) : ("CREDIT_CARD" as const),
    description: `Taxa de inscrição - 1º Prêmio de Literatura Nacional Independente 2027 - ${inscricao.genero}`.slice(0, 500),
    externalReference: `premio-nacional-${inscricao.id}`,
  };
  let cobranca = await criarCobrancaContrato({ ...base, successUrl });
  // Se a Asaas recusar o endereço de retorno, cria sem ele.
  if (!cobranca) cobranca = await criarCobrancaContrato({ ...base, successUrl: "" });
  if (!cobranca) return desfazer("Não foi possível iniciar o pagamento. Tente novamente em instantes.");

  await prisma.inscricaoPremioNacional.update({ where: { id: inscricao.id }, data: { asaasPaymentId: cobranca.id, asaasInvoiceUrl: cobranca.invoiceUrl } });
  return { ok: true, pagamentoUrl: cobranca.invoiceUrl };
}

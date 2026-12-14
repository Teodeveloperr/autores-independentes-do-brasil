import "server-only";
import { list, del } from "@vercel/blob";
import type { InscricaoPremioNacional } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { buscarCobranca, cancelarCobranca, criarTransferenciaPix } from "@/lib/asaas";
import { sendInscricaoPremioNacionalEquipeEmail, sendInscricaoPremioNacionalParticipanteEmail } from "@/lib/email";
import { tamanhoArquivoPrivado, tokenArmazenamentoPrivado } from "@/lib/ebookStorage";
import {
  PREMIO_NACIONAL_ARQUIVOS_ATE,
  PREMIO_NACIONAL_EMAIL_COPIA,
  PREMIO_NACIONAL_EMAIL_PADRAO,
  PREMIO_NACIONAL_PIX_INSTITUTO,
  PREMIO_NACIONAL_VALOR_CENTAVOS,
  caminhoManuscritoPremioNacional,
  extensaoDoManuscrito,
  repasseInstitutoPremioNacionalCentavos,
} from "@/lib/premioNacional";
import { linkManuscritoPremioNacional } from "@/lib/premioNacionalLinks";

// Pagamento da taxa de inscrição do Prêmio Nacional pela plataforma (Pix ou cartão à vista, Asaas). Mesmo desenho do outro prêmio:
// a inscrição nasce "aguardando", o webhook da Asaas a marca como paga (e só então a organização recebe o e-mail), e o repasse
// de 90% do valor pago ao Instituto sai por Pix quando o saldo fica disponível (Pix: na hora; cartão: cerca de 32 dias, pelo cron).
// Os 10% restantes ficam com a plataforma. Toda inscrição daqui já nasce na regra 90/10.

const DIAS_ABANDONADA = 3;

function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dataHoraBrasil(d: Date): string {
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

/** Caminho do manuscrito no armazenamento privado, a partir do nome original guardado na inscrição. */
export function caminhoDoManuscrito(insc: Pick<InscricaoPremioNacional, "pasta" | "manuscritoNome">): string | null {
  const ext = extensaoDoManuscrito(insc.manuscritoNome);
  return ext ? caminhoManuscritoPremioNacional(insc.pasta, ext) : null;
}

/**
 * Chamado a cada PAYMENT_CONFIRMED / PAYMENT_RECEIVED da cobrança de uma inscrição. O primeiro marca a inscrição como paga e avisa
 * a organização e a pessoa; o PAYMENT_RECEIVED (saldo disponível na Asaas) só preenche disponivelEm, que libera o repasse. O valor do
 * repasse é fixo: 90% do valor pago. No Pix o repasse sai logo em seguida; no cartão, pelo cron diário.
 */
export async function registrarPagamentoPremioNacional(
  inscricaoId: string,
  cobranca: { valueCentavos: number; netValueCentavos: number | null },
  evento: string
): Promise<void> {
  const liquido = cobranca.netValueCentavos;
  await prisma.inscricaoPremioNacional.updateMany({
    where: { id: inscricaoId, pagoEm: null, pagamentoStatus: { in: ["aguardando", "cancelado"] } },
    data: {
      pagamentoStatus: "pago",
      pagoEm: new Date(),
      valorCentavos: cobranca.valueCentavos,
      valorLiquidoCentavos: liquido,
      repasseStatus: "pendente",
      repasseValorCentavos: repasseInstitutoPremioNacionalCentavos(cobranca.valueCentavos),
    },
  });

  if (evento === "PAYMENT_RECEIVED") {
    await prisma.inscricaoPremioNacional.updateMany({
      where: { id: inscricaoId, pagamentoStatus: "pago", disponivelEm: null },
      data: { disponivelEm: new Date(), ...(liquido != null ? { valorLiquidoCentavos: liquido } : {}) },
    });
  }

  await garantirEmailsPremioNacionalPago(inscricaoId);

  // Pix: o saldo cai na hora, então o repasse sai agora. Se falhar, o cron das 04:00 UTC tenta de novo; o webhook nunca falha por isso.
  if (evento === "PAYMENT_RECEIVED") {
    try {
      const insc = await prisma.inscricaoPremioNacional.findUnique({ where: { id: inscricaoId } });
      if (insc?.formaPagamento === "pix") await processarRepassePremioNacional(insc);
    } catch (err) {
      console.error(`[premio-nacional] Falha ao repassar na hora o Pix da inscrição ${inscricaoId} (o cron tenta de novo):`, err);
    }
  }
}

/** Avisa a organização e a pessoa (uma única vez) de que a inscrição foi paga. Se o e-mail da equipe falhar, libera a trava para tentar de novo. */
export async function garantirEmailsPremioNacionalPago(inscricaoId: string): Promise<void> {
  const trava = await prisma.inscricaoPremioNacional.updateMany({
    where: { id: inscricaoId, pagamentoStatus: "pago", emailPagoEnviadoEm: null },
    data: { emailPagoEnviadoEm: new Date() },
  });
  if (trava.count === 0) return;

  const insc = await prisma.inscricaoPremioNacional.findUnique({ where: { id: inscricaoId } });
  if (!insc) return;

  const caminho = caminhoDoManuscrito(insc);
  const bytes = caminho ? await tamanhoArquivoPrivado(caminho).catch(() => null) : null;
  try {
    await sendInscricaoPremioNacionalEquipeEmail({
      destino: process.env.PREMIO_NACIONAL_EMAIL_DESTINO || PREMIO_NACIONAL_EMAIL_PADRAO,
      copia: process.env.PREMIO_NACIONAL_EMAIL_COPIA || PREMIO_NACIONAL_EMAIL_COPIA,
      numero: insc.numero,
      nome: insc.nome,
      nomeArtistico: insc.nomeArtistico,
      email: insc.email,
      telefone: insc.telefone,
      cidade: insc.cidade,
      uf: insc.uf,
      titulo: insc.titulo,
      genero: insc.genero,
      sinopse: insc.sinopse,
      biografia: insc.biografia,
      coautores: insc.coautoria ? insc.coautores : null,
      manuscrito: {
        nomeOriginal: insc.manuscritoNome.slice(0, 200),
        tamanho: bytes != null ? tamanhoLegivel(bytes) : tamanhoLegivel(insc.manuscritoBytes),
        url: caminho ? linkManuscritoPremioNacional(caminho) : "",
        sha256: insc.manuscritoSha256,
        caracteres: insc.caracteres,
      },
      conferir: insc.conferirManual ? (insc.conferirMotivo ?? "Conferir a extensão do manuscrito.") : null,
      pagamento: { forma: insc.formaPagamento === "pix" ? "pix" : "cartao", valor: reais(insc.valorCentavos ?? PREMIO_NACIONAL_VALOR_CENTAVOS), confirmadoEm: dataHoraBrasil(insc.pagoEm ?? new Date()) },
    });
  } catch (err) {
    console.error(`[premio-nacional] Falha ao avisar a equipe da inscrição paga ${inscricaoId}:`, err);
    await prisma.inscricaoPremioNacional.update({ where: { id: inscricaoId }, data: { emailPagoEnviadoEm: null } });
    return;
  }
  await sendInscricaoPremioNacionalParticipanteEmail(insc.email, { nome: insc.nome, titulo: insc.titulo, numero: insc.numero }).catch((err) =>
    console.error(`[premio-nacional] Falha ao enviar a confirmação de pagamento à inscrição ${inscricaoId}:`, err)
  );
}

/** Chave Pix do Instituto: a padrão, ou a das variáveis de ambiente (as mesmas do outro prêmio). */
function chavePixInstituto(): { chave: string; tipo: string } {
  return { chave: process.env.PREMIO_PIX_CHAVE || PREMIO_NACIONAL_PIX_INSTITUTO.chave, tipo: process.env.PREMIO_PIX_TIPO || PREMIO_NACIONAL_PIX_INSTITUTO.tipo };
}

/**
 * Repassa ao Instituto, por Pix, 90% do valor pago de uma inscrição. Só sai depois de o saldo estar disponível na Asaas. Antes de
 * transferir, "reserva" a inscrição (status "processando"), para duas execuções do cron ao mesmo tempo nunca pagarem duas vezes;
 * se a transferência falhar, volta para "erro" e o próximo cron tenta de novo.
 */
export async function processarRepassePremioNacional(insc: InscricaoPremioNacional): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (insc.pagamentoStatus !== "pago" || insc.repasseStatus === "transferido" || insc.repasseStatus === "cancelado") return { ok: true };
  if (!insc.disponivelEm) return { ok: false, erro: "Pagamento ainda não está disponível para movimentação na Asaas." };

  const repasse = insc.repasseValorCentavos ?? (insc.valorCentavos != null ? repasseInstitutoPremioNacionalCentavos(insc.valorCentavos) : null);
  if (!repasse || repasse <= 0) {
    const erro = "Valor do repasse ainda não conhecido.";
    await prisma.inscricaoPremioNacional.update({ where: { id: insc.id }, data: { repasseStatus: "erro", repasseErro: erro } });
    return { ok: false, erro };
  }

  const reserva = await prisma.inscricaoPremioNacional.updateMany({
    where: { id: insc.id, repasseStatus: { in: ["pendente", "erro"] } },
    data: { repasseStatus: "processando" },
  });
  if (reserva.count === 0) return { ok: false, erro: "Repasse já está em andamento." };

  // Teto de segurança: nunca repassa mais que 90% da taxa cobrada, nem mais que o líquido conhecido.
  const taxa = insc.valorCentavos ?? PREMIO_NACIONAL_VALOR_CENTAVOS;
  const valor = Math.min(repasse, repasseInstitutoPremioNacionalCentavos(taxa), insc.valorLiquidoCentavos ?? repasse);
  const { chave, tipo } = chavePixInstituto();
  const transferencia = await criarTransferenciaPix({
    valueCentavos: valor,
    pixKey: chave,
    pixKeyType: tipo,
    description: `Repasse inscricao premio nacional - ${insc.id.slice(-6)}`,
    externalReference: `premio-nacional-${insc.id}`,
  });

  if (!transferencia) {
    const erro = "Falha ao criar transferência na Asaas.";
    await prisma.inscricaoPremioNacional.update({ where: { id: insc.id }, data: { repasseStatus: "erro", repasseErro: erro } });
    return { ok: false, erro };
  }

  await prisma.inscricaoPremioNacional.update({
    where: { id: insc.id },
    data: { repasseStatus: "transferido", repasseAsaasTransferId: transferencia.id, repasseValorCentavos: valor, repasseEm: new Date(), repasseErro: null },
  });
  return { ok: true };
}

/** Repasses prontos para sair (pagos, com saldo disponível). Chamado pelo cron diário. */
export async function repassarInscricoesPremioNacionalDisponiveis(): Promise<{ processados: number; liberados: number }> {
  const pendentes = await prisma.inscricaoPremioNacional.findMany({
    where: { pagamentoStatus: "pago", repasseStatus: { in: ["pendente", "erro"] }, disponivelEm: { not: null } },
  });
  let liberados = 0;
  for (const insc of pendentes) {
    const r = await processarRepassePremioNacional(insc);
    if (r.ok) liberados++;
  }
  return { processados: pendentes.length, liberados };
}

/** Pagamento estornado ou contestado: a inscrição deixa de constar como paga; a equipe acerta o resto. */
export async function marcarInscricaoPremioNacionalEstornada(inscricaoId: string, evento: string): Promise<void> {
  await prisma.inscricaoPremioNacional.update({ where: { id: inscricaoId }, data: { pagamentoStatus: "estornado" } });
  await prisma.inscricaoPremioNacional.updateMany({ where: { id: inscricaoId, repasseStatus: { in: ["pendente", "erro", "processando"] } }, data: { repasseStatus: "cancelado" } });
  await prisma.inscricaoPremioNacional.updateMany({
    where: { id: inscricaoId, repasseStatus: "transferido" },
    data: { repasseErro: `Pagamento estornado/contestado depois do repasse (${evento}). Conferir e cobrar do Instituto.` },
  });
  console.error(`[premio-nacional] Inscrição ${inscricaoId} ${evento}: marcada como estornada. Conferir com a pessoa e com o Instituto.`);
}

/**
 * Inscrições que ficaram "aguardando" por dias (a pessoa desistiu na página de pagamento): cancela a cobrança de verdade na Asaas e
 * marca como cancelada, mas só se a Asaas confirmar que ainda não foi paga.
 */
export async function cancelarInscricoesPremioNacionalAbandonadas(): Promise<number> {
  const limite = new Date(Date.now() - DIAS_ABANDONADA * 24 * 60 * 60 * 1000);
  const abandonadas = await prisma.inscricaoPremioNacional.findMany({ where: { pagamentoStatus: "aguardando", createdAt: { lt: limite } } });
  let canceladas = 0;
  for (const insc of abandonadas) {
    if (insc.asaasPaymentId) {
      const cobranca = await buscarCobranca(insc.asaasPaymentId);
      if (!cobranca) continue;
      if (cobranca.status === "RECEIVED" || cobranca.status === "CONFIRMED") continue;
      if (!(await cancelarCobranca(insc.asaasPaymentId))) continue;
    }
    await prisma.inscricaoPremioNacional.updateMany({ where: { id: insc.id, pagamentoStatus: "aguardando" }, data: { pagamentoStatus: "cancelado" } });
    canceladas++;
  }
  return canceladas;
}

/**
 * Regra de validade de uma pasta de manuscrito (função pura, testável). `inscricao` é a inscrição dona da pasta (ou null se não
 * houver) e `enviadoEm` as datas de envio dos arquivos. Manuscrito de inscrição PAGA fica até PREMIO_NACIONAL_ARQUIVOS_ATE (depois do
 * resultado e dos recursos). Pasta sem inscrição (envio abandonado) sai em 7 dias; inscrição que nunca foi paga, em 14 dias.
 */
export function pastaDoPremioNacionalVencida(
  inscricao: { pagamentoStatus: string; createdAt: Date } | null,
  enviadoEm: Date[],
  agora: Date = new Date()
): boolean {
  const dia = 24 * 60 * 60 * 1000;
  if (!inscricao) return enviadoEm.every((d) => d < new Date(agora.getTime() - 7 * dia));
  if (inscricao.pagamentoStatus === "pago" || inscricao.pagamentoStatus === "estornado") return agora > PREMIO_NACIONAL_ARQUIVOS_ATE;
  return inscricao.createdAt < new Date(agora.getTime() - 14 * dia);
}

/** Apaga do armazenamento os manuscritos vencidos (ver pastaDoPremioNacionalVencida). Os dados da inscrição ficam no banco. */
export async function limparArquivosPremioNacional(): Promise<number> {
  const token = tokenArmazenamentoPrivado();
  const arquivos: Array<{ pathname: string; uploadedAt: Date }> = [];
  let cursor: string | undefined;
  do {
    const pagina = await list({ prefix: "premio-nacional/", limit: 1000, cursor, token });
    arquivos.push(...pagina.blobs.map((b) => ({ pathname: b.pathname, uploadedAt: b.uploadedAt })));
    cursor = pagina.hasMore ? pagina.cursor : undefined;
  } while (cursor);
  if (arquivos.length === 0) return 0;

  const porPasta = new Map<string, Array<{ pathname: string; uploadedAt: Date }>>();
  for (const a of arquivos) {
    const pasta = a.pathname.split("/")[1] ?? "";
    porPasta.set(pasta, [...(porPasta.get(pasta) ?? []), a]);
  }
  const inscricoes = await prisma.inscricaoPremioNacional.findMany({
    where: { pasta: { in: [...porPasta.keys()] } },
    select: { pasta: true, pagamentoStatus: true, createdAt: true },
  });
  const porPastaInscricao = new Map(inscricoes.map((i) => [i.pasta, i]));

  const apagar: string[] = [];
  for (const [pasta, itens] of porPasta) {
    if (pastaDoPremioNacionalVencida(porPastaInscricao.get(pasta) ?? null, itens.map((a) => a.uploadedAt))) apagar.push(...itens.map((a) => a.pathname));
  }
  for (let i = 0; i < apagar.length; i += 100) await del(apagar.slice(i, i + 100), { token });
  return apagar.length;
}

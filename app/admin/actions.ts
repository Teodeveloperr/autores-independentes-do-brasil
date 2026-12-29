"use server";

import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { createAdminSession, deleteAdminSession, createAdminPending2FA, getAdminPending2FA, deleteAdminPending2FA } from "@/lib/session";
import { requireAdmin } from "@/lib/auth";
import { excluirOuEncerrarAutor } from "@/lib/authorDeletion";
import { cancelarAssinaturaAtiva } from "@/app/assinatura/actions";
import { listarCobrancasRecebidas, buscarCobranca } from "@/lib/asaas";
import { recalcularAvaliacaoAutor } from "@/lib/reviews";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { gerarSegredoTotp, gerarOtpauthUri, verificarCodigoTotp, gerarCodigosBackup } from "@/lib/totp";
import { criarLinkRedefinicaoSenha } from "@/lib/passwordReset";
import { caminhoDoManuscrito } from "@/lib/premioNacionalPagamento";
import { linkManuscritoPremioNacional } from "@/lib/premioNacionalLinks";
import { sendAccountCreatedEmail, sendPedidoImpressaoEquipeEmail } from "@/lib/email";
import { liberarAcessoEbook, revogarAcessoEbook, enviarEmailAcessoLiberado } from "@/lib/leitorAcesso";
import { autorTemRepasseEbookPendente } from "@/lib/pedidoEbook";
import { TODOS_PLANOS, planoAdminExpiraEm, type CicloConcessaoAdmin } from "@/lib/plans";
import { sanitizeExternalUrl } from "@/lib/format";
import { CONVITE_ARTIGO_DIAS_MAX, CONVITE_ARTIGO_USOS_MAX } from "@/lib/blogColaborador";
import { gerarTokenConvite } from "@/lib/conviteArtigo";
import { extrairYoutubeId } from "@/lib/youtube";
import { CHAT_NOME_ADMIN } from "@/lib/chat";
import { MESES_EVENTO } from "@/lib/painelOptions";
import { CATEGORIAS_AGENDA_ADMIN, CATEGORIAS_GALERIA_ADMIN, CATEGORIAS_OPORTUNIDADES, CATEGORIAS_BLOG } from "@/lib/adminOptions";
import { REGIOES_OPORTUNIDADES } from "@/lib/regioes";
import { emailSchema, textoSchema, intSchema, primeiroErroZod } from "@/lib/validation";
import { validarImagemAssinatura } from "@/lib/contrato/assinaturaImagem";
import { PLANO_PREMIUM_PLUS } from "@/lib/contrato/config";
import { STATUS_IMPRESSAO, numeroDoPedidoImpressao, tamanhoLegivel } from "@/lib/impressao";
import { linhasDoPedido, linksDoPedido, novoTokenDePedido } from "@/lib/impressaoPedido";
import { kitPorId } from "@/lib/kits";
import { removerHorarioPremiumPlus, reservarHorarioPremiumPlus, validarHorarioPremiumPlus } from "@/lib/contrato/agenda";
import { validarSenhaEquipe } from "@/lib/senhaEquipe";
import { TIPOS_CHAVE_PIX, chavePixValida } from "@/lib/pixKey";
import type { ChatMensagemRow } from "@/app/painel/actions";

export type AdminLoginState = { error?: string; precisa2fa?: boolean } | undefined;

export async function adminLogin(
  _prev: AdminLoginState,
  formData: FormData
): Promise<AdminLoginState> {
  const senha = (formData.get("senha") as string) || "";
  if (!senha) {
    return { error: "Informe sua senha." };
  }

  const ip = await getClientIp();
  const permitido = await checkRateLimit(`admin-login:${ip}`, 5, 15);
  if (!permitido) {
    return { error: "Muitas tentativas de login. Aguarde alguns minutos e tente novamente." };
  }

  const admin = await prisma.admin.findFirst({ orderBy: { createdAt: "asc" } });
  if (!admin) {
    return { error: "Nenhuma conta de administrador foi configurada ainda." };
  }

  const senhaOk = await bcrypt.compare(senha, admin.senhaHash);
  if (!senhaOk) {
    return { error: "Senha incorreta. Tente novamente." };
  }

  if (admin.totpEnabled) {
    await createAdminPending2FA(admin.id);
    return { precisa2fa: true };
  }

  await createAdminSession(admin.id);
  return undefined;
}

export type Verify2FAState = { error?: string } | undefined;

export async function verificarCodigo2FA(_prev: Verify2FAState, formData: FormData): Promise<Verify2FAState> {
  const codigo = ((formData.get("codigo") as string) || "").trim();
  if (!codigo) {
    return { error: "Digite o código de 6 dígitos ou um código de backup." };
  }

  const pending = await getAdminPending2FA();
  if (!pending) {
    return { error: "Sessão de login expirada. Volte e faça login novamente." };
  }

  const ip = await getClientIp();
  const permitido = await checkRateLimit(`admin-2fa:${ip}`, 8, 10);
  if (!permitido) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }

  const admin = await prisma.admin.findUnique({ where: { id: pending.pendingAdminId } });
  if (!admin || !admin.totpEnabled || !admin.totpSecret) {
    await deleteAdminPending2FA();
    return { error: "Sessão inválida. Faça login novamente." };
  }

  if (verificarCodigoTotp(admin.totpSecret, codigo)) {
    await deleteAdminPending2FA();
    await createAdminSession(admin.id);
    return undefined;
  }

  const codigoBackup = codigo.toUpperCase();
  for (const hash of admin.totpBackupCodes) {
    if (await bcrypt.compare(codigoBackup, hash)) {
      await prisma.admin.update({
        where: { id: admin.id },
        data: { totpBackupCodes: admin.totpBackupCodes.filter((h) => h !== hash) },
      });
      await deleteAdminPending2FA();
      await createAdminSession(admin.id);
      return undefined;
    }
  }

  return { error: "Código inválido. Tente novamente." };
}

export async function adminLogout() {
  await deleteAdminSession();
}

export async function iniciarConfiguracao2FA() {
  const admin = await requireAdmin();
  const secret = gerarSegredoTotp();
  const otpauthUri = gerarOtpauthUri(secret, admin.email);
  const qrDataUrl = await QRCode.toDataURL(otpauthUri);
  return { secret, qrDataUrl };
}

export type Confirmar2FAState = { error?: string; backupCodes?: string[] } | undefined;

export async function confirmarAtivacao2FA(_prev: Confirmar2FAState, formData: FormData): Promise<Confirmar2FAState> {
  const admin = await requireAdmin();
  const secret = (formData.get("secret") as string) || "";
  const codigo = ((formData.get("codigo") as string) || "").trim();

  if (!secret || !codigo) {
    return { error: "Preencha o código do aplicativo autenticador." };
  }
  if (!verificarCodigoTotp(secret, codigo)) {
    return { error: "Código incorreto. Confira o aplicativo e tente novamente." };
  }

  const backupCodes = gerarCodigosBackup();
  const backupCodesHash = await Promise.all(backupCodes.map((c) => bcrypt.hash(c, 10)));

  await prisma.admin.update({
    where: { id: admin.id },
    data: { totpSecret: secret, totpEnabled: true, totpBackupCodes: backupCodesHash },
  });

  revalidatePath("/admin");
  return { backupCodes };
}

export type Desativar2FAState = { error?: string; ok?: boolean } | undefined;

export async function desativar2FA(_prev: Desativar2FAState, formData: FormData): Promise<Desativar2FAState> {
  const admin = await requireAdmin();
  const senha = (formData.get("senha") as string) || "";

  const senhaOk = await bcrypt.compare(senha, admin.senhaHash);
  if (!senhaOk) {
    return { error: "Senha incorreta." };
  }

  await prisma.admin.update({
    where: { id: admin.id },
    data: { totpSecret: null, totpEnabled: false, totpBackupCodes: [] },
  });

  revalidatePath("/admin");
  return { ok: true };
}

const anoAtualAdmin = new Date().getFullYear();

const collectiveEventSchema = z.object({
  nome: textoSchema(150, false),
  dia: intSchema(1, 31),
  mes: z.enum(MESES_EVENTO),
  ano: intSchema(2020, anoAtualAdmin + 10),
  categoria: z.enum(CATEGORIAS_AGENDA_ADMIN),
  local: textoSchema(200, false),
  periodo: textoSchema(60, false),
});

function collectiveEventDataFromForm(formData: FormData) {
  const parsed = collectiveEventSchema.safeParse({
    nome: ((formData.get("nome") as string) || "Evento").trim(),
    dia: (formData.get("dia") as string) || "1",
    mes: (formData.get("mes") as string) || "JAN",
    ano: (formData.get("ano") as string) || String(anoAtualAdmin),
    categoria: (formData.get("categoria") as string) || CATEGORIAS_AGENDA_ADMIN[0],
    local: ((formData.get("local") as string) || "—").trim(),
    periodo: (formData.get("periodo") as string) || "",
  });
  if (!parsed.success) {
    return { error: primeiroErroZod(parsed.error) };
  }

  return {
    data: {
      nome: parsed.data.nome || "Evento",
      dia: parsed.data.dia,
      mes: parsed.data.mes,
      ano: parsed.data.ano,
      categoria: parsed.data.categoria,
      local: parsed.data.local || "—",
      periodo: parsed.data.periodo || null,
    },
  };
}

export async function addCollectiveEvent(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();

  const parsed = collectiveEventDataFromForm(formData);
  if ("error" in parsed) return parsed;

  await prisma.collectiveEvent.create({ data: parsed.data });

  revalidatePath("/admin");
  revalidatePath("/eventos");
  revalidatePath("/");
  return {};
}

export async function updateCollectiveEvent(id: string, formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();

  const parsed = collectiveEventDataFromForm(formData);
  if ("error" in parsed) return parsed;

  await prisma.collectiveEvent.update({ where: { id }, data: parsed.data });

  revalidatePath("/admin");
  revalidatePath("/eventos");
  revalidatePath("/");
  return {};
}

export async function removeCollectiveEvent(id: string) {
  await requireAdmin();
  await prisma.collectiveEvent.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/eventos");
  revalidatePath("/");
}

const opportunitySchema = z.object({
  nome: textoSchema(150),
  categoria: z.enum(CATEGORIAS_OPORTUNIDADES),
  regiao: z.enum(REGIOES_OPORTUNIDADES),
  estado: textoSchema(60, false),
  valor: textoSchema(60, false),
});

function opportunityDataFromForm(formData: FormData): { error: string } | { data: { nome: string; categoria: string; regiao: string; prazoFinal: Date | null; estado: string; valor: string | null; link: string } } {
  const link = sanitizeExternalUrl((formData.get("link") as string) || "");
  if (!link) {
    return { error: "Informe um link válido para a oportunidade." };
  }
  // Fluxo contínuo = edital sem data de encerramento: prazoFinal fica nulo.
  const fluxoContinuo = formData.get("fluxoContinuo") === "on";
  const prazoFinal = fluxoContinuo ? null : new Date(`${(formData.get("prazoFinal") as string) || ""}T00:00:00`);
  if (prazoFinal && Number.isNaN(prazoFinal.getTime())) {
    return { error: "Informe um prazo final válido ou marque fluxo contínuo." };
  }

  const parsed = opportunitySchema.safeParse({
    nome: (formData.get("nome") as string) || "",
    categoria: (formData.get("categoria") as string) || CATEGORIAS_OPORTUNIDADES[0],
    regiao: (formData.get("regiao") as string) || REGIOES_OPORTUNIDADES[0],
    estado: (formData.get("estado") as string) || "",
    valor: (formData.get("valor") as string) || "",
  });
  if (!parsed.success) {
    return { error: primeiroErroZod(parsed.error) };
  }

  return {
    data: {
      nome: parsed.data.nome,
      categoria: parsed.data.categoria,
      regiao: parsed.data.regiao,
      prazoFinal,
      estado: parsed.data.estado,
      valor: parsed.data.valor || null,
      link,
    },
  };
}

export async function addOpportunity(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = opportunityDataFromForm(formData);
  if ("error" in parsed) return parsed;
  await prisma.opportunity.create({ data: parsed.data });
  revalidatePath("/admin");
  revalidatePath("/oportunidades");
  return {};
}

export async function updateOpportunity(id: string, formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = opportunityDataFromForm(formData);
  if ("error" in parsed) return parsed;
  await prisma.opportunity.update({ where: { id }, data: parsed.data });
  revalidatePath("/admin");
  revalidatePath("/oportunidades");
  return {};
}

export async function removeOpportunity(id: string) {
  await requireAdmin();
  await prisma.opportunity.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/oportunidades");
}

const galeriaAdminSchema = z.object({
  titulo: textoSchema(120, false),
  categoria: z.enum(CATEGORIAS_GALERIA_ADMIN),
});

export async function addCollectiveGalleryPhoto(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const url = (formData.get("url") as string) || "";
  if (!url) return {};

  const parsed = galeriaAdminSchema.safeParse({
    titulo: (formData.get("titulo") as string) || "Foto",
    categoria: (formData.get("categoria") as string) || CATEGORIAS_GALERIA_ADMIN[0],
  });
  if (!parsed.success) {
    return { error: primeiroErroZod(parsed.error) };
  }

  await prisma.collectiveGalleryPhoto.create({
    data: {
      titulo: parsed.data.titulo || "Foto",
      categoria: parsed.data.categoria,
      url,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/galeria");
  return {};
}

export async function removeCollectiveGalleryPhoto(id: string) {
  await requireAdmin();
  await prisma.collectiveGalleryPhoto.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/galeria");
}

export type CreateAuthorState = { error?: string; success?: boolean } | undefined;

export async function adminCreateAuthor(_prev: CreateAuthorState, formData: FormData): Promise<CreateAuthorState> {
  await requireAdmin();

  const nome = ((formData.get("nome") as string) || "").trim().slice(0, 120);
  const plano = (formData.get("plano") as string) || "Iniciante";
  const ciclo = (formData.get("ciclo") as string) || undefined;

  if (!nome) {
    return { error: "Preencha o nome." };
  }
  const emailParsed = emailSchema.safeParse((formData.get("email") as string) || "");
  if (!emailParsed.success) {
    return { error: "Informe um e-mail válido." };
  }
  const email = emailParsed.data;

  if (!TODOS_PLANOS.includes(plano)) {
    return { error: "Selecione um plano válido." };
  }
  // Plano pago concedido direto na criação (sem cobrança real) também tem prazo — mesma
  // regra da troca manual de plano de um autor já existente.
  if (plano !== "Iniciante" && ciclo !== "semestral" && ciclo !== "anual") {
    return { error: "Selecione o ciclo (semestral ou anual) do plano." };
  }
  if ((plano === "Autor Premium+" || plano === "Autor Premium+ Nacional") && ciclo !== "anual") {
    return { error: "O plano Premium+ só pode ser concedido no ciclo anual." };
  }

  const existente = await prisma.author.findUnique({ where: { email } });
  if (existente) {
    return { error: "Já existe uma conta cadastrada com esse e-mail." };
  }

  const author = await prisma.author.create({
    data: {
      nome,
      email,
      plano,
      planoConcedidoAdminCiclo: plano !== "Iniciante" ? ciclo : null,
      planoConcedidoAdminAte: plano !== "Iniciante" ? planoAdminExpiraEm(ciclo as CicloConcessaoAdmin) : null,
      anoEntrada: new Date().getFullYear(),
      bio: "Autor(a) independente do coletivo Autores Independentes do Brasil.",
    },
  });

  const setupUrl = await criarLinkRedefinicaoSenha(author.id);
  try {
    await sendAccountCreatedEmail(author.email, author.nome, plano, setupUrl);
  } catch (err) {
    console.error("[admin] Falha ao enviar e-mail de criação de conta:", err);
  }

  revalidatePath("/admin");
  revalidatePath("/autores");
  return { success: true };
}

/** Marca um aviso da aba "Avisos" como lido. */
export async function marcarAvisoLido(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  await prisma.avisoAdmin.updateMany({ where: { id, lidoEm: null }, data: { lidoEm: new Date() } });
  revalidatePath("/admin");
  return {};
}

export async function marcarTodosAvisosLidos(): Promise<{ error?: string }> {
  await requireAdmin();
  await prisma.avisoAdmin.updateMany({ where: { lidoEm: null }, data: { lidoEm: new Date() } });
  revalidatePath("/admin");
  return {};
}

export async function removeAuthor(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  if (await autorTemRepasseEbookPendente(id)) {
    return { error: "Este autor tem vendas de e-book com repasse em andamento (cartão leva ~32 dias). Aguarde o repasse sair, ou suspenda a conta em vez de excluir." };
  }
  // Cancela a cobrança recorrente (Pix Automático, cartão, Mercado Pago) antes de apagar a conta, como na exclusão feita
  // pela própria autora. Sem isso a autorização continua ativa na Asaas e a pessoa segue sendo cobrada sem conta.
  const autor = await prisma.author.findUnique({ where: { id } });
  if (autor) await cancelarAssinaturaAtiva(autor);

  // Com leitores ativos, a conta é encerrada (dados pessoais apagados) e os e-books vendidos continuam disponíveis a eles.
  await excluirOuEncerrarAutor(id);

  revalidatePath("/admin");
  revalidatePath("/autores");
  revalidatePath("/livros");
  revalidatePath("/");
  return {};
}

async function setAuthorStatus(id: string, status: "ativo" | "suspenso") {
  await requireAdmin();
  // Conta encerrada não volta: os dados pessoais já foram apagados.
  if ((await prisma.author.findUnique({ where: { id }, select: { status: true } }))?.status === "encerrado") return;
  await prisma.author.update({ where: { id }, data: { status } });
  revalidatePath("/admin");
  revalidatePath("/autores");
  revalidatePath("/livros");
  revalidatePath(`/perfil/${id}`);
  revalidatePath("/");
}

export async function suspendAuthor(id: string) {
  await setAuthorStatus(id, "suspenso");
}

export async function reactivateAuthor(id: string) {
  await setAuthorStatus(id, "ativo");
}

export async function alterarPlanoAutor(id: string, plano: string, ciclo?: string): Promise<{ error?: string }> {
  await requireAdmin();

  if (!TODOS_PLANOS.includes(plano)) {
    return { error: "Plano inválido." };
  }

  // Concessão manual pelo admin (sem cobrança real por trás) tem prazo — expira sozinha
  // via cron e volta pro Iniciante, a menos que o admin renove antes.
  if (plano === "Iniciante") {
    await prisma.author.update({
      where: { id },
      data: { plano, planoConcedidoAdminCiclo: null, planoConcedidoAdminAte: null },
    });
  } else {
    if (ciclo !== "semestral" && ciclo !== "anual") {
      return { error: "Selecione o ciclo (semestral ou anual) da concessão." };
    }
    if ((plano === "Autor Premium+" || plano === "Autor Premium+ Nacional") && ciclo !== "anual") {
      return { error: "O plano Premium+ só pode ser concedido no ciclo anual." };
    }
    await prisma.author.update({
      where: { id },
      data: {
        plano,
        planoConcedidoAdminCiclo: ciclo,
        planoConcedidoAdminAte: planoAdminExpiraEm(ciclo as CicloConcessaoAdmin),
        // Concessão renovada: o aviso de "perto de vencer" volta a valer para o novo prazo.
        planoParceladoLembreteEnviadoEm: null,
      },
    });
  }
  revalidatePath("/admin");
  revalidatePath("/autores");
  revalidatePath("/livros");
  revalidatePath(`/perfil/${id}`);
  revalidatePath("/");
  return {};
}

// Troca manual do plano de um autor que já tem assinatura paga ativa (cartão recorrente ou
// Pix Automático via Asaas). Diferente de alterarPlanoAutor (que grava uma concessão com
// prazo, pra quem não paga de verdade), essa função só sobrescreve o campo `plano` — que é
// o que controla os recursos/comissão liberados — sem tocar em nada da assinatura real
// (asaasSubscriptionId, ciclo, valor, status): a cobrança continua rodando exatamente como
// estava, só os recursos exibidos pro autor é que mudam.
export async function alterarPlanoAutorComAssinaturaAtiva(id: string, plano: string): Promise<{ error?: string }> {
  await requireAdmin();

  if (!TODOS_PLANOS.includes(plano)) {
    return { error: "Plano inválido." };
  }

  await prisma.author.update({ where: { id }, data: { plano } });

  revalidatePath("/admin");
  revalidatePath("/autores");
  revalidatePath("/livros");
  revalidatePath(`/perfil/${id}`);
  revalidatePath("/");
  return {};
}

export async function removeReview(id: string) {
  await requireAdmin();

  const review = await prisma.review.findUnique({ where: { id } });
  if (!review) return;

  await prisma.$transaction(async (tx) => {
    await tx.review.delete({ where: { id } });
    await recalcularAvaliacaoAutor(tx, review.authorId);
  });

  revalidatePath("/admin");
  revalidatePath(`/perfil/${review.authorId}`);
}

const articleSchema = z.object({
  titulo: textoSchema(200, false),
  resumo: textoSchema(1000, false),
  conteudo: textoSchema(50000, false),
  categoria: z.enum(CATEGORIAS_BLOG),
  autorNome: textoSchema(120, false),
});

type ArticleData = { titulo: string; resumo: string; conteudo: string; categoria: string; autorNome: string; capaUrl: string | null };

// Erros lançados com throw numa Server Action ficam sem mensagem em produção e derrubam a
// tela inteira se o cliente não capturar — por isso essa função sempre retorna { error }
// em vez de lançar, e addArticle/updateArticle repassam isso pro formulário tratar.
function articleDataFromForm(formData: FormData): { error: string } | { data: ArticleData } {
  const parsed = articleSchema.safeParse({
    titulo: (formData.get("titulo") as string) || "Artigo",
    resumo: (formData.get("resumo") as string) || "",
    conteudo: (formData.get("conteudo") as string) || "",
    categoria: (formData.get("categoria") as string) || CATEGORIAS_BLOG[2],
    autorNome: (formData.get("autorNome") as string) || "Coletivo",
  });
  if (!parsed.success) {
    return { error: primeiroErroZod(parsed.error) };
  }

  return {
    data: {
      titulo: parsed.data.titulo || "Artigo",
      resumo: parsed.data.resumo,
      conteudo: parsed.data.conteudo,
      categoria: parsed.data.categoria,
      autorNome: parsed.data.autorNome || "Coletivo",
      capaUrl: (formData.get("capaUrl") as string) || null,
    },
  };
}

export async function addArticle(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = articleDataFromForm(formData);
  if ("error" in parsed) return parsed;

  await prisma.article.create({ data: parsed.data });
  revalidatePath("/admin");
  revalidatePath("/blog");
  return {};
}

export async function updateArticle(id: string, formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = articleDataFromForm(formData);
  if ("error" in parsed) return parsed;

  await prisma.article.update({ where: { id }, data: parsed.data });
  revalidatePath("/admin");
  revalidatePath("/blog");
  return {};
}

/** Convite para um colaborador escrever um artigo no blog sem ter conta: devolve o código que vai no link. */
export async function criarConviteArtigo(nome: string, dias: number, usos: number): Promise<{ error?: string; token?: string }> {
  await requireAdmin();
  const diasOk = Math.floor(Number(dias));
  const usosOk = Math.floor(Number(usos));
  if (!(diasOk >= 1 && diasOk <= CONVITE_ARTIGO_DIAS_MAX)) return { error: `A validade deve ficar entre 1 e ${CONVITE_ARTIGO_DIAS_MAX} dias.` };
  if (!(usosOk >= 1 && usosOk <= CONVITE_ARTIGO_USOS_MAX)) return { error: `O número de artigos deve ficar entre 1 e ${CONVITE_ARTIGO_USOS_MAX}.` };
  const token = gerarTokenConvite();
  await prisma.conviteArtigo.create({
    data: { token, nome: String(nome ?? "").trim().slice(0, 120) || null, expiraEm: new Date(Date.now() + diasOk * 24 * 60 * 60 * 1000), usosMax: usosOk },
  });
  revalidatePath("/admin");
  return { token };
}

/** Cancela um convite: o link deixa de funcionar na hora. Artigos já enviados por ele continuam na fila. */
export async function revogarConviteArtigo(id: string) {
  await requireAdmin();
  await prisma.conviteArtigo.delete({ where: { id } }).catch(() => undefined);
  revalidatePath("/admin");
}

/** Aprova um artigo de colaborador: passa a aparecer no blog, com a data de hoje. */
export async function aprovarArtigo(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const r = await prisma.article.updateMany({ where: { id, status: "pendente" }, data: { status: "publicado", createdAt: new Date() } });
  if (r.count === 0) return { error: "Este artigo não está mais aguardando aprovação." };
  revalidatePath("/admin");
  revalidatePath("/blog");
  revalidatePath("/");
  return {};
}

export async function removeArticle(id: string) {
  await requireAdmin();
  await prisma.article.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/blog");
}

function talkShowDataFromForm(formData: FormData): { error: string } | { data: { titulo: string; descricao: string | null; youtubeUrl: string } } {
  const titulo = ((formData.get("titulo") as string) || "").trim().slice(0, 200);
  const descricao = ((formData.get("descricao") as string) || "").trim().slice(0, 1000) || null;
  const youtubeUrl = ((formData.get("youtubeUrl") as string) || "").trim();

  if (!titulo || !youtubeUrl) {
    return { error: "Preencha o título e o link do YouTube." };
  }
  if (!extrairYoutubeId(youtubeUrl)) {
    return { error: "Link do YouTube inválido. Use um link como https://www.youtube.com/watch?v=... ou https://youtu.be/..." };
  }
  return { data: { titulo, descricao, youtubeUrl } };
}

export async function addTalkShowVideo(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = talkShowDataFromForm(formData);
  if ("error" in parsed) return parsed;

  await prisma.talkShowVideo.create({ data: parsed.data });
  revalidatePath("/admin");
  revalidatePath("/talk-show");
  return {};
}

export async function updateTalkShowVideo(id: string, formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const parsed = talkShowDataFromForm(formData);
  if ("error" in parsed) return parsed;

  await prisma.talkShowVideo.update({ where: { id }, data: parsed.data });
  revalidatePath("/admin");
  revalidatePath("/talk-show");
  return {};
}

export async function removeTalkShowVideo(id: string) {
  await requireAdmin();
  await prisma.talkShowVideo.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/talk-show");
}

export type CobrancaFaltante = {
  id: string;
  valorCentavos: number;
  invoiceUrl: string;
  status: string;
  paymentDate: string | null;
  tipo: "assinatura" | "venda";
};

/**
 * Compara as cobranças recebidas/confirmadas na Asaas num mês com o que já está gravado
 * no nosso banco (SubscriptionPayment/Order) — só pra conferência manual, não altera nada.
 */
export async function reconciliarReceita(
  mesChave: string
): Promise<{ error?: string; faltantes?: CobrancaFaltante[]; totalConferido?: number }> {
  await requireAdmin();

  if (!/^\d{4}-\d{2}$/.test(mesChave)) {
    return { error: "Mês inválido — use o formato AAAA-MM." };
  }

  const [ano, mes] = mesChave.split("-").map(Number);
  const desde = new Date(ano, mes - 1, 1);
  const ate = new Date(ano, mes, 0, 23, 59, 59);

  const cobrancas = await listarCobrancasRecebidas({
    desde: desde.toISOString().slice(0, 10),
    ate: ate.toISOString().slice(0, 10),
  });

  // A Asaas devolve as cobranças pela data em que foram RECEBIDAS no mês, e o cartão só é
  // recebido (liquidado) ~32 dias depois da venda. Por isso a comparação não pode filtrar os
  // nossos registros pelo mês de criação: uma venda de setembro liquidada em outubro estaria
  // gravada, mas fora desse filtro, e apareceria como "sem registro". Compara com tudo.
  const [pagamentosAssinatura, pedidos, contratos, contratosSergipe, contratosPernambuco, contratosCeara] = await Promise.all([
    prisma.subscriptionPayment.findMany({ select: { asaasPaymentId: true } }),
    prisma.order.findMany({ where: { asaasPaymentId: { not: null } }, select: { asaasPaymentId: true } }),
    prisma.contratoBienal.findMany({ where: { asaasPaymentId: { not: null } }, select: { asaasPaymentId: true } }),
    prisma.contratoSergipe.findMany({ where: { asaasPaymentId: { not: null } }, select: { asaasPaymentId: true } }),
    prisma.contratoPernambuco.findMany({ where: { asaasPaymentId: { not: null } }, select: { asaasPaymentId: true } }),
    prisma.contratoCeara.findMany({ where: { asaasPaymentId: { not: null } }, select: { asaasPaymentId: true } }),
  ]);
  const idsConhecidos = new Set([
    ...pagamentosAssinatura.map((r) => r.asaasPaymentId),
    ...pedidos.map((r) => r.asaasPaymentId as string),
    ...contratos.map((r) => r.asaasPaymentId as string),
    ...contratosSergipe.map((r) => r.asaasPaymentId as string),
    ...contratosPernambuco.map((r) => r.asaasPaymentId as string),
    ...contratosCeara.map((r) => r.asaasPaymentId as string),
  ]);

  // Cobrança sem "subscription" não é necessariamente venda de livro — Pix Automático não
  // usa esse campo, é identificado pelo customer. Busca os customers de assinatura via Pix
  // conhecidos (autor ou cadastro pendente) pra classificar certo.
  const customersPixConhecidos = new Set([
    ...(await prisma.author.findMany({ where: { asaasPixCustomerId: { not: null } }, select: { asaasPixCustomerId: true } })).map((a) => a.asaasPixCustomerId),
    ...(await prisma.pendingSignup.findMany({ where: { asaasPixCustomerId: { not: null } }, select: { asaasPixCustomerId: true } })).map((p) => p.asaasPixCustomerId),
  ]);

  const faltantes: CobrancaFaltante[] = cobrancas
    .filter((c) => !idsConhecidos.has(c.id))
    .map((c) => ({
      id: c.id,
      valorCentavos: c.valueCentavos,
      invoiceUrl: c.invoiceUrl,
      status: c.status,
      paymentDate: c.paymentDate,
      tipo: c.subscription || customersPixConhecidos.has(c.customer) ? "assinatura" : "venda",
    }));

  return { faltantes, totalConferido: cobrancas.length };
}

/**
 * Registra no banco uma assinatura paga na Asaas que o webhook não gravou (aparece na
 * conferência de receita como "sem registro"). Só aceita cobrança já paga, que ainda não
 * esteja registrada, e só quando dá pra identificar o autor com segurança. Não mexe no
 * plano do autor, só grava o pagamento pra receita refletir o que entrou.
 */
export async function registrarCobrancaFaltante(paymentId: string): Promise<{ error?: string }> {
  await requireAdmin();

  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) return { error: "Código de cobrança inválido." };

  const cobranca = await buscarCobranca(paymentId);
  if (!cobranca) return { error: "Não encontrei essa cobrança na Asaas." };
  if (cobranca.status !== "RECEIVED" && cobranca.status !== "CONFIRMED") {
    return { error: `A cobrança está com status ${cobranca.status}, ainda não paga.` };
  }

  const [jaAssinatura, jaPedido, jaContrato, jaContratoSergipe, jaContratoPernambuco, jaContratoCeara] = await Promise.all([
    prisma.subscriptionPayment.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } }),
    prisma.order.findFirst({ where: { asaasPaymentId: paymentId }, select: { id: true } }),
    prisma.contratoBienal.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } }),
    prisma.contratoSergipe.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } }),
    prisma.contratoPernambuco.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } }),
    prisma.contratoCeara.findUnique({ where: { asaasPaymentId: paymentId }, select: { id: true } }),
  ]);
  if (jaAssinatura || jaPedido || jaContrato || jaContratoSergipe || jaContratoPernambuco || jaContratoCeara) return { error: "Essa cobrança já está registrada." };

  const selecao = { id: true, plano: true, planoPendente: true } as const;
  let candidatos: { id: string; plano: string; planoPendente: string | null }[] = [];
  if (cobranca.subscription) {
    candidatos = await prisma.author.findMany({ where: { asaasSubscriptionId: cobranca.subscription }, select: selecao, take: 2 });
    // Mensalidade do Pix Automático: vem com "subscription" da Asaas, mas o autor de Pix não
    // tem esse código guardado. Procura pelo customer, só em autor sem assinatura de cartão.
    if (candidatos.length === 0 && cobranca.customer) {
      candidatos = await prisma.author.findMany({
        where: { OR: [{ asaasPixCustomerId: cobranca.customer }, { asaasCustomerId: cobranca.customer }], asaasSubscriptionId: null },
        select: selecao,
        take: 2,
      });
    }
  } else if (cobranca.installment) {
    candidatos = await prisma.author.findMany({ where: { asaasParceladoInstallmentId: cobranca.installment }, select: selecao, take: 2 });
  } else if (cobranca.customer) {
    candidatos = await prisma.author.findMany({
      where: { OR: [{ asaasPixCustomerId: cobranca.customer }, { asaasCustomerId: cobranca.customer }] },
      select: selecao,
      take: 2,
    });
  }
  if (candidatos.length !== 1) {
    return {
      error:
        candidatos.length === 0
          ? `Não achei nenhum autor ligado a essa cobrança (cliente ${cobranca.customer ?? "-"}, assinatura ${cobranca.subscription ?? "-"}).`
          : "Mais de um autor ligado a essa cobrança. Registre com cuidado, fora do painel.",
    };
  }

  const autor = candidatos[0];
  const plano = autor.planoPendente ?? autor.plano;
  if (plano === "Iniciante") return { error: "O autor está no plano Iniciante, então não dá pra saber a que plano esse pagamento se refere." };
  // Premium+ gera um repasse automático a um parceiro na criação do pagamento; registrar à mão
  // sem esse repasse deixaria a conta errada. Fica de fora do botão.
  if (plano === "Autor Premium+" || plano === "Autor Premium+ Nacional") return { error: "Pagamento de Premium+ tem repasse ao parceiro e precisa ser registrado com cuidado, fora do painel." };

  // Usa a data real do recebimento (e não a de hoje) pra receita cair no mês certo.
  const dataRecebimento = cobranca.paymentDate ? new Date(`${cobranca.paymentDate}T12:00:00-03:00`) : new Date();

  await prisma.subscriptionPayment.create({
    data: {
      authorId: autor.id,
      plano,
      valorCentavos: cobranca.valueCentavos,
      valorLiquidoCentavos: cobranca.netValueCentavos,
      asaasPaymentId: paymentId,
      createdAt: dataRecebimento,
      disponivelEm: cobranca.status === "RECEIVED" ? dataRecebimento : null,
    },
  });

  revalidatePath("/admin");
  return {};
}

/**
 * Busca na Asaas o valor líquido (já descontada a tarifa) e a disponibilidade (se o saldo
 * já está liberado pra movimentação — status RECEIVED) dos pagamentos de assinatura e
 * pedidos de livro que ainda não têm essa informação gravada — cobre registros de antes
 * dessas informações passarem a ser gravadas pelo próprio webhook.
 */
export async function atualizarValoresLiquidos(): Promise<{ atualizados: number; falhas: number }> {
  await requireAdmin();

  let atualizados = 0;
  let falhas = 0;

  const assinaturasPendentes = await prisma.subscriptionPayment.findMany({
    where: { OR: [{ valorLiquidoCentavos: null }, { disponivelEm: null }] },
    select: { id: true, asaasPaymentId: true },
  });
  for (const pagamento of assinaturasPendentes) {
    const cobranca = await buscarCobranca(pagamento.asaasPaymentId);
    if (!cobranca) {
      falhas++;
      continue;
    }
    await prisma.subscriptionPayment.update({
      where: { id: pagamento.id },
      data: {
        valorLiquidoCentavos: cobranca.netValueCentavos,
        disponivelEm: cobranca.status === "RECEIVED" ? new Date() : null,
      },
    });
    atualizados++;
  }

  const pedidosPendentes = await prisma.order.findMany({
    where: {
      status: { notIn: ["Aguardando pagamento", "Cancelado"] },
      asaasPaymentId: { not: null },
      OR: [{ valorLiquidoCentavos: null }, { disponivelEm: null }],
    },
    select: { id: true, asaasPaymentId: true, valorCentavos: true, freteCentavos: true },
  });
  const pedidosPorCobranca = new Map<string, typeof pedidosPendentes>();
  for (const pedido of pedidosPendentes) {
    if (!pedido.asaasPaymentId) continue;
    const lista = pedidosPorCobranca.get(pedido.asaasPaymentId) ?? [];
    lista.push(pedido);
    pedidosPorCobranca.set(pedido.asaasPaymentId, lista);
  }
  for (const [asaasPaymentId, linhas] of pedidosPorCobranca) {
    const cobranca = await buscarCobranca(asaasPaymentId);
    if (!cobranca) {
      falhas += linhas.length;
      continue;
    }
    const totalBrutoCobranca = linhas.reduce((sum, r) => sum + r.valorCentavos + (r.freteCentavos ?? 0), 0);
    const proporcaoLiquida =
      totalBrutoCobranca > 0 && cobranca.netValueCentavos != null ? cobranca.netValueCentavos / totalBrutoCobranca : null;
    for (const linha of linhas) {
      await prisma.order.update({
        where: { id: linha.id },
        data: {
          valorLiquidoCentavos:
            proporcaoLiquida != null ? Math.round((linha.valorCentavos + (linha.freteCentavos ?? 0)) * proporcaoLiquida) : null,
          disponivelEm: cobranca.status === "RECEIVED" ? new Date() : null,
        },
      });
      atualizados++;
    }
  }

  revalidatePath("/admin");
  return { atualizados, falhas };
}

// Chat da Comunidade (autores) visto e usado pelo admin — mesma sala única. O admin não
// tem conta de Author, então as mensagens dele ficam com authorId nulo e deAdmin=true.
export async function listarMensagensChatAdmin(): Promise<ChatMensagemRow[]> {
  await requireAdmin();

  const mensagens = await prisma.chatMensagem.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { author: { select: { nome: true, fotoUrl: true } } },
  });

  return mensagens.reverse().map((m) => ({
    id: m.id,
    texto: m.texto,
    createdAt: m.createdAt,
    authorId: m.authorId,
    authorNome: m.deAdmin ? CHAT_NOME_ADMIN : (m.author?.nome ?? "Autor removido"),
    authorFotoUrl: m.deAdmin ? null : (m.author?.fotoUrl ?? null),
    deAdmin: m.deAdmin,
  }));
}

export async function enviarMensagemChatAdmin(texto: string): Promise<{ error?: string }> {
  await requireAdmin();

  const parsed = textoSchema(1000).safeParse(texto);
  if (!parsed.success) {
    return { error: "Escreva algo antes de enviar." };
  }

  await prisma.chatMensagem.create({ data: { texto: parsed.data, deAdmin: true } });
  return {};
}

export async function removerMensagemChat(id: string) {
  await requireAdmin();
  await prisma.chatMensagem.delete({ where: { id } });
}

// Chave Pix de destino do repasse automático da fatia do parceiro em cada assinatura
// Premium+ (ver lib/repasseParceiro.ts) — única pra toda a plataforma, guardada no
// registro do Admin (hoje só existe um).
export async function atualizarChavePixParceiro(formData: FormData): Promise<{ error?: string }> {
  const admin = await requireAdmin();

  const pixKey = ((formData.get("pixKey") as string) || "").trim();
  const pixKeyType = (formData.get("pixKeyType") as string) || "";

  if (!pixKey || !TIPOS_CHAVE_PIX.has(pixKeyType)) {
    return { error: "Informe uma chave Pix e o tipo dela." };
  }
  if (!chavePixValida(pixKeyType, pixKey)) {
    return { error: "Chave Pix inválida para o tipo selecionado." };
  }

  await prisma.admin.update({
    where: { id: admin.id },
    data: { premiumPlusPixKey: pixKey, premiumPlusPixKeyType: pixKeyType },
  });

  revalidatePath("/admin");
  return {};
}

// Assinatura da contratada nos contratos da Bienal: cadastrada uma vez e aplicada
// automaticamente em todos os PDFs gerados depois. Fica só no banco, nunca em endereço público.
export async function salvarAssinaturaContratada(assinaturaPng: string): Promise<{ error?: string }> {
  await requireAdmin();
  const imagem = validarImagemAssinatura(assinaturaPng);
  if (!imagem) return { error: "Assinatura inválida. Assine de novo ou envie outra imagem (PNG ou JPEG, até 400 KB)." };

  await prisma.contratoConfig.upsert({
    where: { id: "unico" },
    create: { id: "unico", assinaturaContratadaPng: imagem },
    update: { assinaturaContratadaPng: imagem },
  });
  revalidatePath("/admin");
  revalidatePath("/contrato-bienal");
  return {};
}

// Horário do Premium+ na Bienal: o admin troca ou libera a qualquer momento (o autor só até o prazo).
export async function definirHorarioBienalPremiumPlus(authorId: string, dia: string, horaInicio: number): Promise<{ error?: string }> {
  await requireAdmin();
  const autor = await prisma.author.findUnique({ where: { id: authorId }, select: { plano: true } });
  if (!autor || autor.plano !== PLANO_PREMIUM_PLUS) return { error: "Este autor não está no plano Premium+." };
  const erro = validarHorarioPremiumPlus(dia, horaInicio);
  if (erro) return { error: erro };
  const resultado = await reservarHorarioPremiumPlus(authorId, dia, horaInicio);
  if (!resultado.ok) return { error: resultado.erro };
  revalidatePath("/admin");
  return {};
}

export async function removerHorarioBienalPremiumPlus(authorId: string): Promise<{ error?: string }> {
  await requireAdmin();
  await removerHorarioPremiumPlus(authorId);
  revalidatePath("/admin");
  return {};
}

export async function removerAssinaturaContratada(): Promise<{ error?: string }> {
  await requireAdmin();
  await prisma.contratoConfig.updateMany({ where: { id: "unico" }, data: { assinaturaContratadaPng: null } });
  revalidatePath("/admin");
  revalidatePath("/contrato-bienal");
  return {};
}

// ---------------------------------------------------------------------------------------------
// E-books: acessos dos leitores (suporte). Tudo passa pelas mesmas funções da venda automática.
// ---------------------------------------------------------------------------------------------
export async function revogarAcessoEbookAdmin(acessoId: string, motivo: string): Promise<{ error?: string }> {
  await requireAdmin();
  const acesso = await prisma.acessoEbook.findUnique({ where: { id: acessoId } });
  if (!acesso) return { error: "Acesso não encontrado." };
  const texto = motivo.trim();
  if (!texto) return { error: "Informe o motivo da revogação." };
  await revogarAcessoEbook({ leitorId: acesso.leitorId, bookId: acesso.bookId, motivo: `Admin: ${texto}` });
  revalidatePath("/admin");
  return {};
}

export async function reativarAcessoEbookAdmin(acessoId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const acesso = await prisma.acessoEbook.findUnique({ where: { id: acessoId } });
  if (!acesso) return { error: "Acesso não encontrado." };
  await prisma.acessoEbook.update({ where: { id: acessoId }, data: { revogadoEm: null, motivoRevogacao: null } });
  revalidatePath("/admin");
  return {};
}

/** Manda de novo o e-mail de acesso (com link novo, se o leitor ainda não criou a senha). */
export async function reenviarAcessoEbookAdmin(acessoId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const acesso = await prisma.acessoEbook.findUnique({ where: { id: acessoId }, include: { leitor: true, book: { select: { titulo: true } } } });
  if (!acesso) return { error: "Acesso não encontrado." };
  if (acesso.revogadoEm) return { error: "Este acesso está revogado. Reative-o antes de reenviar o e-mail." };
  try {
    await enviarEmailAcessoLiberado(acesso.leitor, [acesso.book.titulo]);
  } catch (err) {
    console.error("[admin] Falha ao reenviar o e-mail de acesso ao e-book:", err);
    return { error: "Não foi possível enviar o e-mail agora. Tente de novo em instantes." };
  }
  return {};
}

/** Sai de todos os aparelhos do leitor (conta compartilhada ou aparelho perdido). */
export async function encerrarSessoesLeitorAdmin(leitorId: string): Promise<{ error?: string }> {
  await requireAdmin();
  await prisma.leitorSessao.deleteMany({ where: { leitorId } });
  revalidatePath("/admin");
  return {};
}

/** Libera um e-book a alguém sem passar por pagamento (cortesia, correção de suporte). */
export async function liberarAcessoEbookManual(email: string, bookId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const emailValido = emailSchema.safeParse(email);
  if (!emailValido.success) return { error: primeiroErroZod(emailValido.error) };
  const livro = await prisma.book.findUnique({ where: { id: bookId }, select: { titulo: true, formato: true, ebookStatus: true } });
  if (!livro || livro.formato !== "ebook") return { error: "Livro não encontrado." };
  if (livro.ebookStatus !== "pronto") return { error: "Este e-book ainda não está pronto para leitura." };
  try {
    const { leitor } = await liberarAcessoEbook({ email: emailValido.data, bookId });
    await enviarEmailAcessoLiberado(leitor, [livro.titulo]);
  } catch (err) {
    console.error("[admin] Falha ao liberar o acesso ao e-book:", err);
    return { error: "Não foi possível concluir agora. Confira se o acesso foi criado na lista." };
  }
  revalidatePath("/admin");
  return {};
}

/** Muda a situação de um pedido de impressão (aparece para o autor em "Meus pedidos de impressão"). */
export async function atualizarStatusPedidoImpressao(id: string, status: string): Promise<{ error?: string }> {
  await requireAdmin();
  if (!Object.prototype.hasOwnProperty.call(STATUS_IMPRESSAO, status)) return { error: "Situação inválida." };
  const atualizado = await prisma.pedidoImpressao.updateMany({ where: { id }, data: { status } });
  if (atualizado.count === 0) return { error: "Pedido não encontrado." };
  revalidatePath("/admin");
  revalidatePath("/painel");
  return {};
}

/**
 * Gera um novo link (sem login) para baixar a capa e o miolo de um pedido de impressão, para a equipe
 * encaminhar à gráfica. O link só é guardado como hash, então não dá para recuperar o antigo: gerar um novo
 * invalida o anterior (inclusive o que foi no e-mail).
 */
export async function gerarLinkGraficaPedidoImpressao(id: string): Promise<{ error?: string; capa?: string; miolo?: string }> {
  await requireAdmin();
  const { token, hash } = novoTokenDePedido();
  const atualizado = await prisma.pedidoImpressao.updateMany({ where: { id }, data: { tokenHash: hash } });
  if (atualizado.count === 0) return { error: "Pedido não encontrado." };
  return linksDoPedido(token);
}

/** Reenvia para contato@ o e-mail do pedido de impressão, com links novos (os anteriores deixam de valer). */
export async function reenviarEmailPedidoImpressao(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const pedido = await prisma.pedidoImpressao.findUnique({
    where: { id },
    include: { author: { select: { nome: true, email: true } }, pedidoKit: { select: { numero: true, kit: true } } },
  });
  if (!pedido) return { error: "Pedido não encontrado." };

  const { token, hash } = novoTokenDePedido();
  await prisma.pedidoImpressao.update({ where: { id }, data: { tokenHash: hash } });
  const links = linksDoPedido(token);
  const kit = pedido.pedidoKit ? kitPorId(pedido.pedidoKit.kit) : null;
  const nome = pedido.author?.nome ?? pedido.contatoNome ?? "—";
  try {
    await sendPedidoImpressaoEquipeEmail({
      numeroTexto: numeroDoPedidoImpressao(pedido.numero),
      autorNome: pedido.author ? nome : `${nome} (sem cadastro na plataforma)`,
      autorEmail: pedido.author?.email ?? pedido.contatoEmail ?? "",
      autorTelefone: pedido.contatoTelefone,
      especificacoes: linhasDoPedido(pedido, kit && pedido.pedidoKit ? { nome: kit.nome, numero: pedido.pedidoKit.numero } : null),
      observacoes: pedido.observacoes,
      capa: { nome: pedido.capaNome, tamanho: tamanhoLegivel(pedido.capaBytes), url: links.capa },
      miolo: { nome: pedido.mioloNome, tamanho: tamanhoLegivel(pedido.mioloBytes), url: links.miolo },
    });
  } catch (err) {
    // E-mail não saiu: devolve o link antigo para não invalidar à toa o que já foi enviado.
    console.error("[impressao] Falha ao reenviar o e-mail do pedido", pedido.numero, err);
    await prisma.pedidoImpressao.update({ where: { id }, data: { tokenHash: pedido.tokenHash } }).catch(() => undefined);
    return { error: "Não foi possível enviar o e-mail agora. Tente de novo em instantes." };
  }
  return {};
}

/** Link novo (válido por 90 dias) para baixar o manuscrito de uma inscrição paga do Prêmio de Literatura Nacional Independente. */
export async function gerarLinkManuscritoPremioNacional(id: string): Promise<{ url?: string; error?: string }> {
  await requireAdmin();
  const insc = await prisma.inscricaoPremioNacional.findUnique({ where: { id }, select: { pasta: true, manuscritoNome: true, pagamentoStatus: true } });
  if (!insc) return { error: "Inscrição não encontrada." };
  if (insc.pagamentoStatus !== "pago") return { error: "Só as inscrições pagas têm o manuscrito liberado." };
  const caminho = caminhoDoManuscrito(insc);
  if (!caminho) return { error: "Manuscrito não encontrado." };
  return { url: linkManuscritoPremioNacional(caminho) };
}

// ── Contas da equipe (/equipe) ─────────────────────────────────────────────────────────────────────
// Acesso restrito, com login e senha próprios (separados do admin geral). Só o admin cria, desativa e troca a senha.


export async function criarMembroEquipe(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const nome = ((formData.get("nome") as string) || "").trim().slice(0, 120);
  const emailResultado = emailSchema.safeParse(formData.get("email"));
  const senha = (formData.get("senha") as string) || "";
  if (nome.length < 3) return { error: "Informe o nome." };
  if (!emailResultado.success) return { error: "Informe um e-mail válido." };
  const erroSenha = validarSenhaEquipe(senha);
  if (erroSenha) return { error: erroSenha };
  const email = emailResultado.data;
  if (await prisma.membroEquipe.findUnique({ where: { email }, select: { id: true } })) return { error: "Já existe uma conta da equipe com esse e-mail." };
  await prisma.membroEquipe.create({ data: { nome, email, senhaHash: await bcrypt.hash(senha, 12) } });
  revalidatePath("/admin");
  return {};
}

export async function definirSenhaMembroEquipe(id: string, formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const senha = (formData.get("senha") as string) || "";
  const erroSenha = validarSenhaEquipe(senha);
  if (erroSenha) return { error: erroSenha };
  const r = await prisma.membroEquipe.updateMany({ where: { id }, data: { senhaHash: await bcrypt.hash(senha, 12) } });
  if (r.count === 0) return { error: "Conta não encontrada." };
  return {};
}

/** Desativar impede o login e derruba a sessão aberta (a sessão é conferida no banco a cada acesso). */
export async function alternarMembroEquipe(id: string, ativo: boolean): Promise<{ error?: string }> {
  await requireAdmin();
  const r = await prisma.membroEquipe.updateMany({ where: { id }, data: { ativo } });
  if (r.count === 0) return { error: "Conta não encontrada." };
  revalidatePath("/admin");
  return {};
}

export async function excluirMembroEquipe(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  await prisma.membroEquipe.deleteMany({ where: { id } });
  revalidatePath("/admin");
  return {};
}

import "server-only";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { sendAvisoAdminEmail } from "@/lib/email";

export type TipoAvisoAdmin = "pagamento-sem-registro" | "cadastro-nao-concluido" | "conta-excluida";

/**
 * Registra um aviso na aba "Avisos" do painel admin e, se `email` for true, avisa a equipe por e-mail.
 * Nunca lança erro: quem chama (webhook da Asaas, exclusão de conta) não pode falhar por causa do aviso.
 * Com `chave`, o mesmo fato só avisa uma vez (os eventos RECEIVED e CONFIRMED de um pagamento chegam os dois).
 */
export async function registrarAvisoAdmin(input: {
  tipo: TipoAvisoAdmin;
  titulo: string;
  detalhe: string;
  chave?: string;
  email?: boolean;
}): Promise<void> {
  try {
    await prisma.avisoAdmin.create({
      data: { tipo: input.tipo, titulo: input.titulo, detalhe: input.detalhe, chave: input.chave ?? null },
    });
  } catch (err) {
    // Chave repetida: esse fato já foi avisado, não avisa de novo.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return;
    console.error("[aviso-admin] Falha ao gravar o aviso:", err);
    // Sem o registro, ainda tenta o e-mail: ele é o aviso que mais importa para pagamentos.
  }
  if (input.email) {
    await sendAvisoAdminEmail(input.titulo, input.detalhe).catch((err) => console.error("[aviso-admin] Falha ao enviar o e-mail:", err));
  }
}

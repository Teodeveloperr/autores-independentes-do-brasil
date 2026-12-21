"use server";

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { createEquipeSession, deleteEquipeSession } from "@/lib/session";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export type EquipeLoginState = { error?: string } | undefined;

// Hash de uma senha qualquer, só para gastar o mesmo tempo quando o e-mail não existe (não revela quem tem conta).
const HASH_FALSO = bcrypt.hashSync("senha-que-ninguem-usa", 10);

/** Login da equipe: e-mail e senha da conta criada pelo admin. Independe do login do admin geral. */
export async function equipeLogin(_prev: EquipeLoginState, formData: FormData): Promise<EquipeLoginState> {
  const email = ((formData.get("email") as string) || "").trim().toLowerCase();
  const senha = (formData.get("senha") as string) || "";
  if (!email || !senha) return { error: "Informe o e-mail e a senha." };

  const ip = await getClientIp();
  if (!(await checkRateLimit(`equipe-login:${ip}`, 8, 15)) || !(await checkRateLimit(`equipe-login-email:${email}`, 8, 15))) {
    return { error: "Muitas tentativas de login. Aguarde alguns minutos e tente novamente." };
  }

  const membro = await prisma.membroEquipe.findUnique({ where: { email } });
  const senhaOk = await bcrypt.compare(senha, membro?.senhaHash ?? HASH_FALSO);
  if (!membro || !membro.ativo || !senhaOk) return { error: "E-mail ou senha incorretos." };

  await prisma.membroEquipe.update({ where: { id: membro.id }, data: { ultimoAcessoEm: new Date() } });
  await createEquipeSession(membro.id);
  return undefined;
}

export async function equipeLogout() {
  await deleteEquipeSession();
}

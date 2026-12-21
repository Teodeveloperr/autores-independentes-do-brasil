import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAuthorSession, getAdminSession, getEquipeSession } from "@/lib/session";

export const getCurrentAuthor = cache(async () => {
  const session = await getAuthorSession();
  if (!session?.authorId) return null;
  const author = await prisma.author.findUnique({ where: { id: session.authorId } });
  if (author && author.status !== "ativo") return null;
  return author;
});

export async function requireAuthor() {
  const author = await getCurrentAuthor();
  if (!author) redirect("/login");
  return author;
}

export const getCurrentAdmin = cache(async () => {
  const session = await getAdminSession();
  if (!session?.adminId) return null;
  return prisma.admin.findUnique({ where: { id: session.adminId } });
});

export async function requireAdmin() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin");
  return admin;
}

/** Conta da equipe (/equipe) com sessão aberta. Conta desativada pelo admin não entra mais, mesmo com sessão antiga. */
export const getCurrentMembroEquipe = cache(async () => {
  const session = await getEquipeSession();
  if (!session?.equipeId) return null;
  const membro = await prisma.membroEquipe.findUnique({ where: { id: session.equipeId } });
  if (!membro || !membro.ativo) return null;
  return membro;
});

export async function requireMembroEquipe() {
  const membro = await getCurrentMembroEquipe();
  if (!membro) redirect("/equipe");
  return membro;
}

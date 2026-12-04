import "server-only";
import crypto from "node:crypto";
import type { ConviteArtigo } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";

// Convites para escrever no blog sem conta (ver lib/blogColaborador.ts). O token é aleatório (24 bytes) e não adivinhável.

const FORMATO_TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

export function gerarTokenConvite(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** O convite, se ainda vale (existe, não venceu e ainda tem envios sobrando); senão null. */
export async function conviteArtigoValido(token: string | null | undefined): Promise<ConviteArtigo | null> {
  if (!token || !FORMATO_TOKEN.test(token)) return null;
  const convite = await prisma.conviteArtigo.findUnique({ where: { token } });
  if (!convite || convite.expiraEm.getTime() <= Date.now() || convite.usos >= convite.usosMax) return null;
  return convite;
}

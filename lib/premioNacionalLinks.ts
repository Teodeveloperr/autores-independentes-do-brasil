import "server-only";
import crypto from "node:crypto";
import { PREMIO_NACIONAL_LINK_DIAS } from "@/lib/premioNacional";

// Links de download (sem login) do manuscrito de uma inscrição do Prêmio Nacional, enviados no e-mail da organização e gerados
// no admin. O link leva o caminho do arquivo e uma validade, assinados com o segredo do site: não dá para adivinhar nem alterar.

function assinar(caminho: string, expira: number): string {
  const segredo = process.env.AUTH_SECRET;
  if (!segredo) throw new Error("AUTH_SECRET não configurado.");
  return crypto.createHmac("sha256", segredo).update(`premio-nacional-arquivo:${caminho}:${expira}`).digest("hex");
}

export function linkManuscritoPremioNacional(caminho: string, dias: number = PREMIO_NACIONAL_LINK_DIAS): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";
  const expira = Date.now() + dias * 24 * 60 * 60 * 1000;
  return `${siteUrl}/api/premio-nacional/arquivo?p=${encodeURIComponent(caminho)}&e=${expira}&s=${assinar(caminho, expira)}`;
}

export function linkManuscritoPremioNacionalValido(caminho: string, expira: number, assinatura: string): boolean {
  if (!Number.isFinite(expira) || expira < Date.now()) return false;
  const esperado = Buffer.from(assinar(caminho, expira));
  const recebido = Buffer.from(assinatura);
  return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
}

import { abrirArquivoPrivado } from "@/lib/ebookStorage";
import { extensaoDoManuscrito, tipoDoManuscrito } from "@/lib/premioNacional";
import { linkManuscritoPremioNacionalValido } from "@/lib/premioNacionalLinks";

// Download do manuscrito de uma inscrição do Prêmio Nacional pelo link do e-mail da organização ou do painel admin. Não exige
// login: o link é assinado (caminho + validade), ver lib/premioNacionalLinks.ts.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const caminho = url.searchParams.get("p") ?? "";
  const expira = Number(url.searchParams.get("e"));
  const assinatura = url.searchParams.get("s") ?? "";
  if (!/^premio-nacional\/[a-f0-9]{32}\/manuscrito\.(pdf|docx)$/.test(caminho) || !linkManuscritoPremioNacionalValido(caminho, expira, assinatura)) {
    return new Response("Link inválido ou expirado.", { status: 403 });
  }

  const fluxo = await abrirArquivoPrivado(caminho);
  if (!fluxo) return new Response("Arquivo não encontrado.", { status: 404 });

  const ext = extensaoDoManuscrito(caminho) ?? "";
  return new Response(fluxo, {
    headers: {
      "Content-Type": tipoDoManuscrito(ext) ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="manuscrito-premio-nacional.${ext}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

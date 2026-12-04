import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import { conviteArtigoValido } from "@/lib/conviteArtigo";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { magicBytesConferem } from "@/lib/uploadValidation";

// Autoriza o envio da CAPA do artigo de um colaborador (quem tem um link de convite, sem conta): só imagem, até 3 MB,
// só na pasta blog-colaboradores/ e só com um convite válido (o token vai no clientPayload).

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const resposta = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let token: string | null = null;
        try {
          token = clientPayload ? (JSON.parse(clientPayload) as { token?: string }).token ?? null : null;
        } catch {
          token = null;
        }
        if (!(await conviteArtigoValido(token))) throw new Error("Este convite não vale mais.");
        if (!pathname.startsWith("blog-colaboradores/")) throw new Error("Envio inválido.");
        if (!(await checkRateLimit(`blog-colab-upload-ip:${await getClientIp()}`, 15, 60))) {
          throw new Error("Muitos envios em pouco tempo. Aguarde alguns minutos.");
        }
        return {
          allowedContentTypes: ["image/png", "image/jpeg", "image/webp"],
          maximumSizeInBytes: 3 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async ({ blob }) => {
        // O tipo declarado é só o que o navegador disse: confere os bytes reais e remove o arquivo se não baterem.
        const valido = await magicBytesConferem(blob.url, blob.contentType);
        if (!valido) {
          console.error("[blog-colaborador] Arquivo não bate com o tipo declarado, removendo:", blob.url);
          await del(blob.url).catch((err) => console.error("[blog-colaborador] Falha ao remover blob inválido:", err));
        }
      },
    });
    return NextResponse.json(resposta);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Envio falhou." }, { status: 400 });
  }
}

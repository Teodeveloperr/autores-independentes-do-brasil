import "server-only";
import crypto from "node:crypto";
import { unzipSync } from "fflate";

// Leitura do manuscrito do Prêmio de Literatura Nacional Independente: conta os caracteres (com espaços, edital 6.6) e calcula
// o SHA-256 do arquivo. Nunca lança: se não conseguir contar, devolve caracteres null e a inscrição segue marcada para conferência.

export type LeituraManuscrito = {
  sha256: string;
  /** Caracteres com espaços, ou null se não foi possível contar. */
  caracteres: number | null;
  /** PDF: a contagem sai do texto picotado em blocos, então é só aproximada. */
  aproximada: boolean;
};

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Conta os caracteres do texto de um DOCX (word/document.xml): o que está em <w:t>, mais 1 por tabulação e por quebra de linha. */
export function contarCaracteresDocxXml(xml: string): number {
  let total = 0;
  const trecho = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g;
  for (let m = trecho.exec(xml); m; m = trecho.exec(xml)) {
    if (m[1] === undefined) {
      total += 1;
      continue;
    }
    const texto = m[1].replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
      if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTIDADES[e.toLowerCase()] ?? "";
    });
    total += [...texto].length;
  }
  return total;
}

function contarDocx(buffer: Buffer): number | null {
  const arquivos = unzipSync(new Uint8Array(buffer), { filter: (f) => f.name === "word/document.xml" });
  const doc = arquivos["word/document.xml"];
  if (!doc) return null;
  const xml = Buffer.from(doc).toString("utf8");
  const total = contarCaracteresDocxXml(xml);
  return total > 0 ? total : null;
}

/** Tempo máximo para ler um PDF: passou disso, a inscrição segue marcada para conferência em vez de travar o envio. */
const PDF_TEMPO_MAXIMO_MS = 25_000;

async function contarPdf(buffer: Buffer): Promise<number | null> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: false, disableFontFace: true, verbosity: 0 });
  let prazo: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rejeitar) => {
    prazo = setTimeout(() => rejeitar(new Error("tempo esgotado ao ler o PDF")), PDF_TEMPO_MAXIMO_MS);
  });
  const contar = async (): Promise<number | null> => {
    const doc = await tarefa.promise;
    let total = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const conteudo = await pagina.getTextContent();
      for (const item of conteudo.items) {
        if (!("str" in item)) continue;
        total += [...item.str].length;
        // Fim de linha dentro do parágrafo: a quebra vira um espaço (os itens do PDF não trazem o espaço entre as linhas).
        if (item.hasEOL && !item.str.endsWith(" ")) total += 1;
      }
      pagina.cleanup();
    }
    return total > 0 ? total : null;
  };
  try {
    return await Promise.race([contar(), limite]);
  } finally {
    clearTimeout(prazo);
    await tarefa.destroy().catch(() => undefined);
  }
}

export async function lerManuscrito(buffer: Buffer, extensao: string): Promise<LeituraManuscrito> {
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const aproximada = extensao === "pdf";
  try {
    const caracteres = extensao === "docx" ? contarDocx(buffer) : await contarPdf(buffer);
    return { sha256, caracteres, aproximada };
  } catch (err) {
    console.error(`[premio-nacional] Não foi possível contar os caracteres do manuscrito (${extensao}):`, err);
    return { sha256, caracteres: null, aproximada };
  }
}

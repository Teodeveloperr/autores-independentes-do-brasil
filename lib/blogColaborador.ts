// Artigos de colaboradores no blog: quem recebe um link de convite (sem conta na plataforma) escreve o artigo, que fica
// "pendente" até o admin aprovar. Usado no navegador e no servidor, por isso este arquivo não importa nada de servidor.

/** Status do artigo: "publicado" aparece no blog; "pendente" espera a aprovação do admin. */
export type StatusArtigo = "publicado" | "pendente";

/** Validade padrão e limites do convite (dias e número de envios). */
export const CONVITE_ARTIGO_DIAS_PADRAO = 7;
export const CONVITE_ARTIGO_DIAS_MAX = 60;
export const CONVITE_ARTIGO_USOS_MAX = 20;

export const FRASE_COLABORADOR = "Artigo de colaborador. As opiniões expressas são do(a) autor(a) e não representam, necessariamente, o Coletivo.";

/** Endereço público do formulário de um convite. */
export function linkConviteArtigo(token: string, base: string): string {
  return `${base.replace(/\/+$/, "")}/blog/colaborar/${token}`;
}

export type DadosArtigoColaborador = {
  nome: string;
  email: string;
  titulo: string;
  resumo: string;
  conteudo: string;
  categoria: string;
  capaUrl: string;
};

/** Só vale imagem enviada por este fluxo (pasta blog-colaboradores/ do armazenamento público do site). */
export const ENDERECO_IMAGEM_COLABORADOR = /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\/blog-colaboradores\//i;

/**
 * Imagens dentro do texto ("![](endereço)") só ficam se foram enviadas pelo próprio formulário (botão 🖼️). Qualquer outro endereço
 * é trocado pelo texto alternativo: um endereço de fora do site serviria para rastrear leitores.
 */
export function manterSoImagensEnviadas(texto: string): string {
  return texto.replace(/!\[([^\]]*)\]\(([^)]*)\)/g, (inteiro, alt: string, url: string) => (ENDERECO_IMAGEM_COLABORADOR.test(url.trim()) ? inteiro : alt));
}

/** Confere os campos do formulário do colaborador. Devolve a mensagem do primeiro problema, ou null. */
export function validarArtigoColaborador(d: DadosArtigoColaborador, categorias: readonly string[]): string | null {
  const nome = String(d.nome ?? "").trim();
  const email = String(d.email ?? "").trim();
  const titulo = String(d.titulo ?? "").trim();
  const resumo = String(d.resumo ?? "").trim();
  const conteudo = String(d.conteudo ?? "").trim();
  if (nome.length < 2 || nome.length > 120) return "Informe o seu nome.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Informe um e-mail válido.";
  if (titulo.length < 3 || titulo.length > 200) return "Informe o título do artigo.";
  if (resumo.length < 10 || resumo.length > 500) return "O resumo deve ter entre 10 e 500 caracteres.";
  if (conteudo.length < 200) return "O texto do artigo está curto demais (mínimo de 200 caracteres).";
  if (conteudo.length > 30000) return "O texto do artigo está longo demais (máximo de 30.000 caracteres).";
  if (!categorias.includes(String(d.categoria ?? ""))) return "Escolha a categoria.";
  return null;
}

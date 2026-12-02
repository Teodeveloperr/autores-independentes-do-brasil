// E-book gratuito do blog (pop-up de captação): quem preenche nome, e-mail, WhatsApp e perfil recebe o link do PDF; e, se for
// autor ou profissional do livro, também o link do grupo do coletivo. Usado no navegador e no servidor, por isso não
// importa nada de servidor.
// O PDF NÃO fica em public/: vive no armazenamento privado e só sai por um link assinado e com validade
// (ver lib/ebookLeadLinks.ts e app/api/ebook/download), emitido depois do cadastro. O link do grupo também só sai do servidor.

import { GENEROS } from "./genres";
import { UF_REGIAO } from "./regioes";

export const EBOOK_GUIA = {
  slug: "guia-do-autor-independente",
  titulo: "Guia do Autor Independente",
  /** Caminho do PDF no armazenamento privado (subido por scripts/subir-ebook-guia.mts). */
  arquivo: "ebook-leads/Guia-do-Autor-Independente.pdf",
  nomeDownload: "Guia-do-Autor-Independente.pdf",
} as const;

/**
 * Pergunta de filtro do pop-up. `grupo: true` = autores e profissionais do livro: recebem o link do grupo do coletivo.
 * Leitor/outro recebe só o e-book (decisão do coletivo). A ordem é a da tela.
 */
export const PERFIS_LEAD = [
  { id: "autor_publicado", rotulo: "Autor(a) com livro publicado", grupo: true },
  { id: "autor_iniciante", rotulo: "Autor(a) escrevendo, ainda sem livro publicado", grupo: true },
  { id: "ilustrador", rotulo: "Ilustrador(a) ou capista", grupo: true },
  { id: "revisor_editor", rotulo: "Revisor(a), editor(a) ou diagramador(a)", grupo: true },
  { id: "mercado", rotulo: "Livreiro(a), produtor(a) cultural ou mediador(a) de leitura", grupo: true },
  { id: "leitor", rotulo: "Leitor(a)", grupo: false },
  { id: "outro", rotulo: "Outro", grupo: true },
] as const;

export type PerfilLeadId = (typeof PERFIS_LEAD)[number]["id"];

export function perfilDoLead(id: string): (typeof PERFIS_LEAD)[number] | null {
  return PERFIS_LEAD.find((p) => p.id === id) ?? null;
}

/** true se o perfil é de autor ou profissional do livro (tem direito ao grupo do coletivo). */
export function perfilTemGrupo(id: string): boolean {
  return perfilDoLead(id)?.grupo === true;
}

export type DadosLeadEbook = {
  nome: string;
  email: string;
  whatsapp: string;
  /** id de PERFIS_LEAD. */
  perfil: string;
  /** Aceite do contato por e-mail e WhatsApp (LGPD). */
  aceite: boolean;
  /** Autor com livro publicado: título(s) do(s) livro(s). Perfil "outro": a área em que a pessoa atua. */
  detalhe?: string;
};

/** Confere os campos. Devolve a mensagem do primeiro problema, ou null. */
export function validarLeadEbook(d: DadosLeadEbook): string | null {
  const nome = String(d.nome ?? "").trim();
  const email = String(d.email ?? "").trim();
  const whatsapp = String(d.whatsapp ?? "").trim();
  if (nome.length < 2 || nome.length > 150) return "Informe o seu nome.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Informe um e-mail válido.";
  const digitos = whatsapp.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13 || whatsapp.length > 30) return "Informe um WhatsApp com DDD.";
  if (!perfilDoLead(String(d.perfil ?? ""))) return "Escolha o seu perfil.";
  const detalhe = String(d.detalhe ?? "").trim();
  if (d.perfil === "autor_publicado" && detalhe.length < 2) return "Informe o nome do(s) seu(s) livro(s).";
  if (d.perfil === "outro" && detalhe.length < 2) return "Informe qual é a sua área de atuação.";
  if (detalhe.length > 300) return "O texto está longo demais. Resuma um pouco.";
  if (d.aceite !== true) return "Marque a caixa para autorizar o envio do e-book e o contato do coletivo.";
  return null;
}

// ── Segunda tela (opcional): perguntas para conhecer melhor a pessoa ──────────────────────────────────────────────

export const OPCOES_LIVROS_PUBLICADOS = ["1 livro", "2 a 3 livros", "4 ou mais livros"] as const;
export const OPCOES_FORMA_PUBLICACAO = ["De forma independente", "Por editora", "Dos dois jeitos"] as const;
export const OPCOES_ETAPA = ["Ainda escrevendo", "Revisando", "Pronto para publicar"] as const;
export const OPCOES_DIFICULDADE = ["Publicar o livro", "Imprimir", "Vender", "Divulgar"] as const;
export const OPCOES_COMO_CONHECEU = ["Instagram", "Indicação de alguém", "Google", "Bienal ou outro evento", "Outro"] as const;
export const UFS = Object.keys(UF_REGIAO).sort();
export { GENEROS };

/** Respostas opcionais da segunda tela. Tudo é opcional; o servidor só guarda valores das listas acima (ou texto curto). */
export type RespostasExtrasLead = {
  uf?: string;
  instagram?: string;
  comoConheceu?: string;
  livros?: string;
  formaPublicacao?: string;
  genero?: string;
  etapa?: string;
  dificuldade?: string;
  servico?: string;
  /** Preenchidos na primeira tela: títulos dos livros (autor publicado) e área (perfil "outro"). */
  titulos?: string;
  areaOutro?: string;
};

/** Texto do primeiro passo guardado em `respostas`, conforme o perfil. */
export function respostasDoDetalhe(perfil: string, detalhe: string | undefined): RespostasExtrasLead {
  const t = String(detalhe ?? "").trim().slice(0, 300);
  if (!t) return {};
  if (perfil === "autor_publicado") return { titulos: t };
  if (perfil === "outro") return { areaOutro: t.slice(0, 120) };
  return {};
}

/** "@fulano", "instagram.com/fulano/" ou "fulano" viram "fulano"; vazio se não parecer um usuário do Instagram. */
export function normalizarInstagram(texto: string): string {
  let t = String(texto ?? "").trim();
  t = t.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(t) ? t : "";
}

/** Limpa as respostas: só aceita valores das listas (ou texto curto), descarta o resto. Nunca falha: o que não vale é ignorado. */
export function limparRespostasExtras(bruto: RespostasExtrasLead | null | undefined): RespostasExtrasLead {
  const r = bruto ?? {};
  const daLista = (valor: unknown, lista: readonly string[]) => (typeof valor === "string" && lista.includes(valor) ? valor : undefined);
  const texto = (valor: unknown, max: number) => (typeof valor === "string" && valor.trim() ? valor.trim().slice(0, max) : undefined);
  const insta = normalizarInstagram(r.instagram ?? "");
  const limpo: RespostasExtrasLead = {
    uf: daLista(r.uf, UFS),
    instagram: insta || undefined,
    comoConheceu: daLista(r.comoConheceu, OPCOES_COMO_CONHECEU),
    livros: daLista(r.livros, OPCOES_LIVROS_PUBLICADOS),
    formaPublicacao: daLista(r.formaPublicacao, OPCOES_FORMA_PUBLICACAO),
    genero: daLista(r.genero, GENEROS),
    etapa: daLista(r.etapa, OPCOES_ETAPA),
    dificuldade: daLista(r.dificuldade, OPCOES_DIFICULDADE),
    servico: texto(r.servico, 80),
    titulos: texto(r.titulos, 300),
    areaOutro: texto(r.areaOutro, 120),
  };
  return Object.fromEntries(Object.entries(limpo).filter(([, v]) => v !== undefined)) as RespostasExtrasLead;
}

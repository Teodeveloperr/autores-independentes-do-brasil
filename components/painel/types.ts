import type { Prisma } from "@/app/generated/prisma/client";

import type { HorarioEscolhido } from "@/lib/contrato/config";
import type { BienalNacionalId, SlotNacional } from "@/lib/bienalNacional";

/** Participação em bienais do autor Premium Nacional (só carregada para esse plano). */
export type DadosBienalNacionalPainel = {
  reservas: SlotNacional[];
  // Vagas já ocupadas por horário em cada bienal, sem contar as do próprio autor.
  ocupacao: Record<BienalNacionalId, Record<string, number>>;
  // Até quando o plano vale (AAAA-MM-DD), ou null.
  validoAte: string | null;
  // Plano do autor: define se ele escolhe 4h (Nacional) ou 16h (Premium+ Nacional).
  plano: string;
};

/** Dados da agenda da Bienal para o painel do autor Premium+ (só carregados para esse plano). */
export type DadosBienalPainel = {
  reserva: HorarioEscolhido | null;
  // Vagas já ocupadas por horário, sem contar a do próprio autor.
  ocupacao: Record<string, number>;
  podeEscolher: boolean;
};

/** Pedido de impressão, como aparece na lista do painel. */
export type PedidoImpressaoResumo = { id: string; numero: number; titulo: string; tiragem: number; status: string; aguardandoPagamento: boolean; pagamentoUrl: string | null; enviadoEm: string };

/** Autor cadastrado pela editora, com a galeria e a agenda dele. */
export type AutorDaEditoraPainel = {
  id: string;
  nome: string;
  bio: string;
  fotoUrl: string | null;
  href: string;
  fotos: Array<{ id: string; titulo: string; url: string }>;
  eventos: Array<{ id: string; nome: string; diaInicio: number; mes: string; ano: number; local: string }>;
  livros: Array<{ id: string; titulo: string; genero: string; capaUrl: string | null; precoCentavos: number; estoque: number }>;
};

/** Painel da editora (plano Editora Parceira): os autores que ela cadastrou e os limites. */
export type DadosEditoraPainel = {
  limiteAutores: number;
  /** Editora Premium: pode pôr preço e estoque nos livros dos autores (a venda cai na conta da editora). */
  vendeLivros: boolean;
  autores: AutorDaEditoraPainel[];
};

export type PainelView = "editora" | "imprimir" | "bienal" | "dash" | "perfil" | "livros" | "pedidos" | "eventos" | "galeria" | "mensagens" | "chat" | "avaliacoes" | "vendas" | "portfolio" | "divulgacao" | "configuracoes";

export type AuthorWithRelations = Prisma.AuthorGetPayload<{
  omit: { senhaHash: true };
  include: {
    books: true;
    eventos: true;
    fotos: true;
    portfolioEventos: true;
    orders: { include: { book: { select: { capaUrl: true } } } };
    conversas: { include: { mensagens: true } };
    avaliacoes: true;
    passkeys: { omit: { publicKey: true } };
  };
}>;

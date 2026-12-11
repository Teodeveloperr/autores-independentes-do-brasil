/**
 * Cookies "dica" (sem dado sensível, legíveis pelo navegador) que dizem só se há sessão de autor
 * ou de admin aberta. O cabeçalho público usa isso no navegador para mostrar "MEU PAINEL" e
 * "PAINEL ADMIN" sem ler a sessão no servidor, o que deixaria toda página pública sem cache.
 * A autenticação de verdade continua no cookie httpOnly, checado em /painel e /admin.
 */
export const HINT_AUTOR = "aib_tem_painel";
export const HINT_ADMIN = "aib_tem_admin";

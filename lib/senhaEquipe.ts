// Regra de senha das contas da equipe (/equipe). Sem imports de servidor: vale na tela e no servidor.

export const SENHA_EQUIPE_MIN = 10;

export const DICA_SENHA_EQUIPE = `Mínimo de ${SENHA_EQUIPE_MIN} caracteres, com letra maiúscula, minúscula, número e caractere especial (como ! @ # $ %).`;

/** Devolve a mensagem do que falta na senha, ou null se ela atende a regra. */
export function validarSenhaEquipe(senha: string): string | null {
  if (senha.length < SENHA_EQUIPE_MIN) return `A senha precisa ter pelo menos ${SENHA_EQUIPE_MIN} caracteres.`;
  if (!/[a-z]/.test(senha)) return "A senha precisa ter pelo menos uma letra minúscula.";
  if (!/[A-Z]/.test(senha)) return "A senha precisa ter pelo menos uma letra maiúscula.";
  if (!/[0-9]/.test(senha)) return "A senha precisa ter pelo menos um número.";
  if (!/[^A-Za-z0-9]/.test(senha)) return "A senha precisa ter pelo menos um caractere especial (como ! @ # $ %).";
  return null;
}

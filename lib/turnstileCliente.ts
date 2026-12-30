// Utilidades do anti-robô (Cloudflare Turnstile) para os formulários do navegador.

const EXPRESSAO = /turnstile/i;

/** Último código de erro que o widget da Cloudflare informou (ex.: 110200 = domínio não autorizado, 600010 = falha do desafio). */
export function ultimoErroTurnstile(): string | null {
  return (window as unknown as { __turnstileUltimoErro?: string }).__turnstileUltimoErro ?? null;
}

/**
 * Pede outro token ao widget depois de uma tentativa (o token vale uma única vez). Se o widget não existir (script
 * bloqueado por extensão, ainda carregando, widget já removido), a Cloudflare LANÇA um erro; aqui ele é engolido, para
 * nunca esconder a resposta verdadeira do servidor.
 */
export function reiniciarTurnstile(): void {
  try {
    (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
  } catch {
    /* sem widget para reiniciar */
  }
}

/** Token do widget que está na página (campo escondido que a Cloudflare preenche), ou null se ainda não há. */
export function tokenTurnstile(): string | null {
  return document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value || null;
}

/**
 * Espera o widget entregar o token (a verificação invisível leva alguns segundos, mais em celular e rede lenta). Quem toca em
 * "Enviar" logo ao chegar no último passo não deve levar erro por isso: aguarda até o limite e só então desiste (devolve null).
 */
export async function aguardarTokenTurnstile(limiteMs = 20000): Promise<string | null> {
  const inicio = Date.now();
  for (;;) {
    const token = tokenTurnstile();
    if (token) return token;
    if (Date.now() - inicio >= limiteMs) return null;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** true se o erro veio da biblioteca da Cloudflare (mensagem em inglês, sem utilidade para a pessoa). */
export function erroDoTurnstile(err: unknown): boolean {
  return err instanceof Error && EXPRESSAO.test(err.message);
}

export const MENSAGEM_VERIFICACAO_INDISPONIVEL =
  "Não conseguimos carregar a verificação anti-robô. Aguarde alguns segundos e tente de novo; se continuar, desative bloqueadores de anúncios ou extensões de privacidade para este site, ou tente outro navegador.";

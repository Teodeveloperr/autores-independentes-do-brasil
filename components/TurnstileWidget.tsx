"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";

// Widget do Cloudflare Turnstile — precisa estar dentro de um <form>: a própria Cloudflare coloca no
// widget um campo escondido "cf-turnstile-response" com o token de verificação, que sobe junto com o
// resto dos dados do formulário.
//
// O widget é montado de forma EXPLÍCITA (turnstile.render), e não pelo modo automático da Cloudflare.
// O modo automático só procura os campos ".cf-turnstile" UMA vez, quando o script carrega. Quem chega ao
// formulário clicando dentro do site (sem recarregar a página, como no botão "Participar" da home) já tem o
// script carregado de antes, então o campo novo nunca recebia o widget e o envio era recusado por falta do token.

type TurnstileApi = {
  render: (el: HTMLElement, opcoes: Record<string, unknown>) => string;
  remove: (id?: string) => void;
};

export default function TurnstileWidget() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const caixaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!siteKey) return;
    let cancelado = false;
    let tentativas = 0;
    let timer: number | undefined;
    let widgetId: string | null = null;
    const api = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;

    // Se o script da Cloudflare ainda está carregando, espera (até ~20 s).
    const montar = () => {
      if (cancelado) return;
      const t = api();
      if (t && caixaRef.current) {
        try {
          widgetId = t.render(caixaRef.current, {
            sitekey: siteKey,
            // Tenta de novo sozinho se o desafio falhar e guarda o código do erro, para aparecer na mensagem e ajudar a achar a causa.
            retry: "auto",
            "retry-interval": 4000,
            callback: () => {
              (window as unknown as { __turnstileUltimoErro?: string }).__turnstileUltimoErro = undefined;
            },
            "error-callback": (codigo: unknown) => {
              (window as unknown as { __turnstileUltimoErro?: string }).__turnstileUltimoErro = String(codigo);
              console.error("[turnstile] Erro do widget:", codigo);
            },
          });
        } catch (err) {
          console.error("[turnstile] Falha ao montar a verificação anti-robô:", err);
        }
        return;
      }
      if (tentativas++ < 100) timer = window.setTimeout(montar, 200);
    };
    montar();

    return () => {
      cancelado = true;
      window.clearTimeout(timer);
      try {
        if (widgetId) api()?.remove(widgetId);
      } catch {
        /* widget já removido */
      }
    };
  }, [siteKey]);

  // Sem chave configurada ainda (painel da Cloudflare não criado) — não renderiza nada,
  // não trava o formulário.
  if (!siteKey) return null;

  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" async defer />
      <div ref={caixaRef} />
    </>
  );
}

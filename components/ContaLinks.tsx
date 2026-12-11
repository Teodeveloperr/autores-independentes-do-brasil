"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HINT_AUTOR, HINT_ADMIN } from "@/lib/contaHint";

export type ContaHint = { autor: boolean; admin: boolean };

function lerCookie(nome: string) {
  return document.cookie.split("; ").some((c) => c.startsWith(`${nome}=`));
}

/**
 * Lê no navegador se há sessão aberta (pelos cookies "dica"), para o cabeçalho público não
 * precisar ler a sessão no servidor e as páginas públicas poderem ficar em cache.
 */
export function useContaHint(): ContaHint {
  const [conta, setConta] = useState<ContaHint>({ autor: false, admin: false });
  useEffect(() => {
    setConta({ autor: lerCookie(HINT_AUTOR), admin: lerCookie(HINT_ADMIN) });
  }, []);
  return conta;
}

export function imprimirHrefPara(conta: ContaHint) {
  // Quem já tem conta usa a aba do painel; quem não tem, a página pública.
  return conta.autor ? "/painel?aba=imprimir" : "/imprimir";
}

/** Botão "IMPRIMIR MEU LIVRO" e os links de painel do menu desktop. */
export default function HeaderContaLinks({ imprimirAtivo }: { imprimirAtivo: boolean }) {
  const conta = useContaHint();
  return (
    <>
      <Link
        href={imprimirHrefPara(conta)}
        style={{
          border: "2px solid #009B3A",
          color: imprimirAtivo ? "white" : "#009B3A",
          background: imprimirAtivo ? "#009B3A" : "white",
          fontWeight: 700,
          padding: "5px 12px",
          borderRadius: "4px",
        }}
      >
        IMPRIMIR MEU LIVRO
      </Link>
      {conta.autor && (
        <Link href="/painel" prefetch={false} style={{ color: "#009B3A", fontWeight: 600 }}>
          MEU PAINEL
        </Link>
      )}
      {conta.admin && (
        <Link href="/admin" prefetch={false} style={{ color: "#009B3A", fontWeight: 600 }}>
          PAINEL ADMIN
        </Link>
      )}
    </>
  );
}

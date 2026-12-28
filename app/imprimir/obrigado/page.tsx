import type { Metadata } from "next";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import AtualizarAteConfirmar from "@/components/AtualizarAteConfirmar";
import { prisma } from "@/lib/db";
import { numeroDoPedidoImpressao } from "@/lib/impressao";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Pedido de impressão", robots: { index: false } };

const botao: React.CSSProperties = { display: "inline-block", background: "#002776", color: "white", padding: "12px 24px", fontWeight: 600, borderRadius: "4px", fontSize: "14px" };
const titulo: React.CSSProperties = { fontSize: "24px", fontWeight: 700, color: "#002776", marginBottom: "12px" };
const texto: React.CSSProperties = { fontSize: "14px", color: "#444", lineHeight: 1.7, marginBottom: "16px" };

// Página para onde a Asaas devolve quem pagou o pedido de impressão (Pix ou cartão). O código (token) é aleatório, conhecido só por
// quem fez o pedido; a página não mostra dados pessoais, só o estado do pagamento.
export default async function ImpressaoObrigadoPage({ searchParams }: { searchParams: Promise<{ i?: string }> }) {
  const { i: token } = await searchParams;
  const pedido =
    token && /^[A-Za-z0-9_-]{20,40}$/.test(token)
      ? await prisma.pedidoImpressao.findUnique({ where: { token }, select: { pagamentoStatus: true, titulo: true, numero: true } })
      : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <PublicHeader active="imprimir" />
      <section className="section-pad-lg" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "60px 40px", background: "#F6F6F6" }}>
        <div className="section-pad-md" style={{ background: "white", padding: "48px", borderRadius: "8px", maxWidth: "560px", width: "100%", textAlign: "center", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
          {!pedido ? (
            <>
              <h1 style={{ ...titulo, fontSize: "22px" }}>Pedido não encontrado</h1>
              <p style={{ ...texto, color: "#666" }}>Não localizamos este pedido. Se você acabou de pagar, confira o e-mail de confirmação.</p>
              <Link href="/imprimir" style={botao}>Voltar para Imprimir meu livro</Link>
            </>
          ) : pedido.pagamentoStatus === "pago" ? (
            <>
              <h1 style={titulo}>Pagamento confirmado!</h1>
              <p style={texto}>
                Recebemos o pedido <b>{numeroDoPedidoImpressao(pedido.numero)}</b> do livro <b>{pedido.titulo}</b>. Nossa equipe vai conferir os arquivos e entrar em contato por e-mail com a prova e os próximos passos.
              </p>
              <p style={{ ...texto, fontSize: "13px", color: "#666" }}>Enviamos a confirmação para o seu e-mail. Se o autor tem conta na plataforma, o pedido também aparece em &quot;Imprimir meu livro&quot;, no painel.</p>
              <Link href="/" style={botao}>Voltar para o início</Link>
            </>
          ) : pedido.pagamentoStatus === "cancelado" || pedido.pagamentoStatus === "estornado" ? (
            <>
              <h1 style={titulo}>{pedido.pagamentoStatus === "estornado" ? "Pagamento estornado" : "Pedido cancelado"}</h1>
              <p style={texto}>
                {pedido.pagamentoStatus === "estornado" ? "O pagamento deste pedido foi estornado, então ele não segue para a impressão." : "O pagamento deste pedido não foi concluído, então ele não seguiu para a impressão."} Para fazer um novo pedido, volte à página de impressão.
              </p>
              <Link href="/imprimir" style={botao}>Voltar para Imprimir meu livro</Link>
            </>
          ) : (
            <>
              <AtualizarAteConfirmar />
              <h1 style={titulo}>Estamos confirmando o seu pagamento</h1>
              <p style={texto}>Isso costuma levar poucos segundos. Esta página se atualiza sozinha quando o pagamento for confirmado.</p>
              <p style={{ ...texto, fontSize: "13px", color: "#666" }}>
                Se você já pagou e esta mensagem continuar por alguns minutos, não se preocupe: assim que a confirmação chegar, enviaremos um e-mail. Se o pagamento foi recusado, volte à página de impressão e tente de novo.
              </p>
              <Link href="/imprimir" style={botao}>Voltar para Imprimir meu livro</Link>
            </>
          )}
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}

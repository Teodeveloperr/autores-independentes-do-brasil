import type { Metadata } from "next";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import ColaborarArtigoForm from "@/components/blog/ColaborarArtigoForm";
import { conviteArtigoValido } from "@/lib/conviteArtigo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Escreva um artigo para o blog", robots: { index: false, follow: false } };

// Formulário de quem recebeu um link de convite do Coletivo para escrever um artigo no blog, sem precisar de conta.
// O artigo só vai ao ar depois da aprovação do Coletivo.
export default async function ColaborarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const convite = await conviteArtigoValido(token);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <PublicHeader active="blog" />
      <section className="section-pad-lg" style={{ background: "#002776", color: "white", padding: "40px", flex: 1 }}>
        <div style={{ maxWidth: "820px", width: "100%", margin: "0 auto" }}>
          <div className="section-pad-md" style={{ background: "white", color: "#262626", padding: "36px", borderRadius: "8px" }}>
            {convite ? (
              <>
                <h1 style={{ fontSize: "26px", fontWeight: 700, color: "#002776", margin: "0 0 8px" }}>Escreva um artigo para o blog do Coletivo</h1>
                <p style={{ fontSize: "14px", color: "#555", lineHeight: 1.6, margin: "0 0 24px" }}>
                  {convite.nome ? `Olá, ${convite.nome}! ` : ""}Você foi convidado(a) a publicar um artigo no blog do Coletivo Autores Independentes do Brasil. Preencha abaixo: o Coletivo lê o seu texto e, se
                  estiver tudo certo, publica no blog com o seu nome.
                </p>
                <ColaborarArtigoForm token={token} nomeSugerido={convite.nome ?? ""} />
              </>
            ) : (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <h1 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", margin: "0 0 10px" }}>Este convite não vale mais</h1>
                <p style={{ fontSize: "14px", color: "#555", lineHeight: 1.6, margin: "0 0 20px" }}>
                  O link venceu ou já foi usado. Peça um novo convite ao Coletivo.
                </p>
                <Link href="/blog" style={{ display: "inline-block", background: "#002776", color: "white", padding: "12px 24px", fontWeight: 600, borderRadius: "4px", fontSize: "14px" }}>
                  Ir para o blog
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}

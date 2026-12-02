import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import CompartilharEvento from "@/components/CompartilharEvento";
import { prisma } from "@/lib/db";
import { descreverDataEvento, eventoJaAconteceu, formatEventoDia } from "@/lib/format";
import { carregarDadosPrevia, urlPrevia } from "@/lib/previaAutor";
import { perfilHref } from "@/lib/slug";

export const dynamic = "force-dynamic";

// Página pública de um evento da agenda de um autor: é o link que o autor compartilha (WhatsApp, Instagram...).
// Só aparece enquanto o perfil do autor estiver ativo.
async function carregarEvento(id: string) {
  const evento = await prisma.authorEvent.findUnique({
    where: { id },
    include: { author: { select: { id: true, nome: true, slug: true, fotoUrl: true, status: true } } },
  });
  if (!evento || evento.author.status !== "ativo") return null;
  return evento;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const evento = await carregarEvento(id);
  if (!evento) return { title: "Evento não encontrado", robots: { index: false } };

  // Prévia ao colar o link (WhatsApp, Instagram, Facebook): título e dados do evento, com o cartão do autor (foto, nome e
  // capas) como imagem. O "openGraph" da página substitui o do layout por inteiro, então tudo é repetido aqui.
  const quando = descreverDataEvento(evento.diaInicio, evento.diaFim, evento.mes, evento.ano);
  const descricao = `${quando} · ${evento.local} · Participação de ${evento.author.nome}`;
  const previa = evento.author.slug ? await carregarDadosPrevia(evento.author.slug) : null;
  const imagem = previa ? urlPrevia(previa) : "/og-default.jpg";
  return {
    title: `${evento.nome} · ${evento.author.nome}`,
    description: descricao,
    alternates: { canonical: `/evento/${id}` },
    openGraph: {
      type: "website",
      siteName: "Autores Independentes do Brasil",
      locale: "pt_BR",
      title: evento.nome,
      description: descricao,
      images: [{ url: imagem, width: 1200, height: 630, alt: `${evento.nome} - ${evento.author.nome}` }],
    },
    twitter: { card: "summary_large_image", title: evento.nome, description: descricao, images: [imagem] },
  };
}

export default async function EventoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const evento = await carregarEvento(id);
  if (!evento) notFound();

  const quando = descreverDataEvento(evento.diaInicio, evento.diaFim, evento.mes, evento.ano);
  const aconteceu = eventoJaAconteceu(evento.diaInicio, evento.diaFim, evento.mes, evento.ano);
  const perfil = perfilHref(evento.author);
  const confirmado = evento.status === "Confirmado";

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <PublicHeader active="eventos" />
      <section className="section-pad-lg" style={{ background: "#F6F6F6", padding: "40px", flex: 1 }}>
        <article style={{ maxWidth: "760px", margin: "0 auto", background: "white", borderRadius: "12px", overflow: "hidden", boxShadow: "0 2px 12px rgba(0,0,0,0.08)" }}>
          <div className="section-pad-md" style={{ background: "#002776", color: "white", padding: "32px", display: "flex", gap: "24px", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ background: "white", color: "#262626", borderRadius: "8px", padding: "12px 20px", textAlign: "center", flexShrink: 0, minWidth: "96px" }}>
              <div style={{ fontSize: "30px", fontWeight: 700, color: "#C0392B", lineHeight: 1.1 }}>{formatEventoDia(evento.diaInicio, evento.diaFim)}</div>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#666", marginTop: "2px" }}>{evento.mes} {evento.ano}</div>
            </div>
            <div style={{ flex: 1, minWidth: "220px" }}>
              <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "1.5px", textTransform: "uppercase", color: "#FFDF00", marginBottom: "6px" }}>Evento</div>
              <h1 style={{ fontSize: "28px", fontWeight: 700, margin: 0, lineHeight: 1.2 }}>{evento.nome}</h1>
            </div>
          </div>

          <div className="section-pad-md" style={{ padding: "28px 32px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "16px", color: "#262626" }}>
              <div>🗓️ <b>{quando}</b></div>
              <div>📍 {evento.local}</div>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "14px" }}>
              {aconteceu ? (
                <span style={{ fontSize: "12px", fontWeight: 700, padding: "5px 12px", borderRadius: "12px", background: "#EEE", color: "#666" }}>Evento já realizado</span>
              ) : (
                <span style={{ fontSize: "12px", fontWeight: 700, padding: "5px 12px", borderRadius: "12px", background: confirmado ? "#E3F4E9" : "#FDF3D7", color: confirmado ? "#009B3A" : "#A87900" }}>
                  {confirmado ? "Participação confirmada" : "Participação a confirmar"}
                </span>
              )}
            </div>

            <div style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap", marginTop: "28px", paddingTop: "24px", borderTop: "1px solid #EEE" }}>
              {evento.author.fotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- foto de perfil enviada pelo autor, tamanho fixo pequeno
                <img src={evento.author.fotoUrl} alt={evento.author.nome} width={64} height={64} style={{ width: "64px", height: "64px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
              ) : (
                <div style={{ width: "64px", height: "64px", borderRadius: "50%", background: "#002776", color: "white", fontSize: "26px", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {evento.author.nome.charAt(0).toUpperCase()}
                </div>
              )}
              <div style={{ flex: 1, minWidth: "180px" }}>
                <div style={{ fontSize: "12px", color: "#777" }}>Participação de</div>
                <div style={{ fontSize: "18px", fontWeight: 700, color: "#002776" }}>{evento.author.nome}</div>
              </div>
              <Link href={perfil} style={{ background: "#009B3A", color: "white", padding: "11px 20px", borderRadius: "6px", fontWeight: 700, fontSize: "14px", textDecoration: "none" }}>
                Conhecer o autor
              </Link>
            </div>

            <div style={{ marginTop: "28px" }}>
              <CompartilharEvento id={evento.id} nome={evento.nome} quando={quando} local={evento.local} titulo="Compartilhe este evento" />
            </div>
          </div>
        </article>
      </section>
      <PublicFooter />
    </div>
  );
}

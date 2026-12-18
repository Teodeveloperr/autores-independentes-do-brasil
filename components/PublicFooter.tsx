import Link from "next/link";
import Image from "next/image";
import { contratoSergipeAberto } from "@/lib/contratoSergipe/config";
import { contratoPernambucoAberto } from "@/lib/contratoPernambuco/config";
import { contratoCearaAberto } from "@/lib/contratoCeara/config";

// Contato de quem desenvolveu o site (WhatsApp): mostrado no rodapé quando a página pede (hoje, só a home).
const CREDITO_URL = "https://wa.me/5579991821546";

export default function PublicFooter({
  variant = "full",
  showAdminLink = false,
  mostrarCredito = false,
}: {
  variant?: "full" | "minimal";
  showAdminLink?: boolean;
  mostrarCredito?: boolean;
}) {
  if (variant === "minimal") {
    return (
      <footer
        style={{
          background: "#002776",
          color: "white",
          padding: "24px 40px",
          borderTop: "1px solid rgba(255,255,255,0.2)",
          textAlign: "center",
          fontSize: "12px",
        }}
      >
        <p style={{ color: "rgba(255,255,255,0.7)" }}>
          © 2026 Autores Independentes do Brasil. Todos os direitos reservados. ·{" "}
          <Link prefetch={false} href="/termos-de-uso" style={{ color: "rgba(255,255,255,0.7)" }}>
            Termos de Uso
          </Link>{" "}
          ·{" "}
          <Link prefetch={false} href="/politica-de-privacidade" style={{ color: "rgba(255,255,255,0.7)" }}>
            Política de Privacidade
          </Link>
        </p>
      </footer>
    );
  }

  return (
    <footer className="section-pad-md" style={{ background: "#002776", color: "white", padding: "40px", marginTop: "60px" }}>
      <div
        className="responsive-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "40px",
          maxWidth: "1400px",
          margin: "0 auto",
        }}
      >
        <div>
          <Image
            src="/logo-footer-white-text.png"
            alt="Logo"
            width={160}
            height={40}
            style={{ height: "40px", width: "auto", objectFit: "contain", marginBottom: "16px" }}
          />
          <p style={{ fontSize: "13px", lineHeight: 1.6 }}>
            Coletivo de escritores valorizando histórias, conectando pessoas.
          </p>
        </div>
        <div>
          <div style={{ fontWeight: 700, marginBottom: "16px", fontSize: "13px" }}>NAVEGAÇÃO</div>
          <nav
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px 24px",
              fontSize: "13px",
            }}
          >
            <Link prefetch={false} href="/" style={{ color: "white" }}>Home</Link>
            <Link prefetch={false} href="/coletivo" style={{ color: "white" }}>O Coletivo</Link>
            <Link prefetch={false} href="/autores" style={{ color: "white" }}>Autores</Link>
            <Link prefetch={false} href="/livros" style={{ color: "white" }}>Livros</Link>
            <Link prefetch={false} href="/eventos" style={{ color: "white" }}>Eventos</Link>
            <Link prefetch={false} href="/blog" style={{ color: "white" }}>Blog</Link>
            <Link prefetch={false} href="/galeria" style={{ color: "white" }}>Galeria</Link>
            <Link prefetch={false} href="/contrato-bienal" style={{ color: "white" }}>Bienal do Rio 2027</Link>
            {contratoSergipeAberto() && <Link prefetch={false} href="/contrato-bienal-sergipe" style={{ color: "white" }}>Bienal de Sergipe 2027</Link>}
            {contratoPernambucoAberto() && <Link prefetch={false} href="/contrato-bienal-pernambuco" style={{ color: "white" }}>Bienal de Pernambuco 2027</Link>}
            {contratoCearaAberto() && <Link prefetch={false} href="/contrato-bienal-ceara" style={{ color: "white" }}>Bienal do Ceará 2027</Link>}
            <Link prefetch={false} href="/#contato" style={{ color: "white" }}>Contato</Link>
          </nav>
        </div>
      </div>
      <div
        style={{
          borderTop: "1px solid rgba(255,255,255,0.2)",
          marginTop: "24px",
          paddingTop: "16px",
          textAlign: "center",
          fontSize: "12px",
          color: "rgba(255,255,255,0.7)",
        }}
      >
        <p>
          © 2026 Autores Independentes do Brasil. Todos os direitos reservados. ·{" "}
          <Link prefetch={false} href="/termos-de-uso" style={{ color: "rgba(255,255,255,0.7)" }}>
            Termos de Uso
          </Link>{" "}
          ·{" "}
          <Link prefetch={false} href="/politica-de-privacidade" style={{ color: "rgba(255,255,255,0.7)" }}>
            Política de Privacidade
          </Link>
          {showAdminLink && (
            <>
              {" "}
              ·{" "}
              <Link prefetch={false} href="/admin" style={{ color: "rgba(255,255,255,0.7)" }}>
                Área administrativa
              </Link>
            </>
          )}
        </p>
        {mostrarCredito && (
          <p style={{ marginTop: "6px" }}>
            Desenvolvido por{" "}
            <a
              href={CREDITO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Falar com Teodoro Web Designer pelo WhatsApp"
              style={{ color: "rgba(255,255,255,0.7)", textDecoration: "underline" }}
            >
              Teodoro Web Designer
            </a>
          </p>
        )}
      </div>
    </footer>
  );
}

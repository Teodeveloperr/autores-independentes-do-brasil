import type { Metadata } from "next";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import Regulamento from "@/components/premioNacional/Regulamento";
import InscricaoPremioNacionalForm from "@/components/premioNacional/InscricaoPremioNacionalForm";
import { PREMIO_NACIONAL_VALOR_CENTAVOS, situacaoInscricoesPremioNacional } from "@/lib/premioNacional";

// Revalidada a cada 5 minutos: a abertura e o encerramento das inscrições são conferidos de novo a cada geração (o servidor
// também confere o prazo em cada envio, então um atraso de minutos aqui não deixa ninguém se inscrever fora do prazo).
export const revalidate = 300;
// A conferência do manuscrito (leitura do arquivo e contagem de caracteres) roda numa ação desta página: dá tempo para PDFs grandes.
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "1º Prêmio de Literatura Nacional Independente 2027",
  description: "Edital nº 01/2027 e ficha de inscrição do 1º Prêmio de Literatura Nacional Independente: cinco manuscritos inéditos publicados, 100 exemplares e lançamento na Bienal do Livro Rio 2027. Inscrições de 14/12/2026 a 23/03/2027.",
};

const VALOR = (PREMIO_NACIONAL_VALOR_CENTAVOS / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const caixa: React.CSSProperties = { background: "white", padding: "32px", borderRadius: "8px" };

export default function PremioNacionalPage() {
  const situacao = situacaoInscricoesPremioNacional();
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <PublicHeader active="premio-nacional" />
      <section style={{ background: "#1E3A8A", color: "white", padding: "48px 40px", textAlign: "center" }} className="section-pad-lg">
        <p style={{ margin: 0, fontSize: "14px", letterSpacing: "0.08em", opacity: 0.85 }}>EDITAL Nº 01/2027</p>
        <h1 style={{ fontSize: "34px", fontWeight: 700, margin: "10px auto 12px", maxWidth: "760px", lineHeight: 1.2 }}>1º Prêmio de Literatura Nacional Independente</h1>
        <p style={{ margin: "0 auto", maxWidth: "680px", fontSize: "16px", lineHeight: 1.6, opacity: 0.95 }}>
          Cinco manuscritos inéditos contemplados, com suporte editorial completo, publicação pelo Selo Autores Independentes do Brasil, 100 exemplares impressos e lançamento na Bienal do Livro Rio 2027.
        </p>
        <p style={{ margin: "16px 0 0", fontSize: "14px", opacity: 0.9 }}>Inscrições de 14/12/2026 a 23/03/2027 · Taxa de {VALOR} por manuscrito</p>
      </section>
      <section className="section-pad-lg" style={{ background: "#F6F6F6", padding: "32px 40px 56px", flex: 1 }}>
        <div style={{ maxWidth: "820px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "24px" }}>
          <div className="section-pad-md" style={{ ...caixa, maxHeight: "560px", overflowY: "auto" }}>
            <Regulamento />
          </div>
          <div className="section-pad-md" style={caixa}>
            {situacao === "abertas" ? (
              <InscricaoPremioNacionalForm />
            ) : (
              <div role="status" style={{ textAlign: "center", color: "#333", lineHeight: 1.6 }}>
                <h2 style={{ fontSize: "20px", fontWeight: 700, color: "#002776", margin: "0 0 8px" }}>
                  {situacao === "em-breve" ? "Inscrições em breve" : "Inscrições encerradas"}
                </h2>
                <p style={{ margin: 0 }}>
                  {situacao === "em-breve"
                    ? "As inscrições abrem em 14 de dezembro de 2026. Leia o edital acima enquanto isso."
                    : "O prazo de inscrição terminou em 23 de março de 2027. O resultado final será divulgado pelos canais oficiais do Autores Independentes do Brasil."}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}

export default function PremiumPlusBienalDestaque() {
  return (
    <div style={{ maxWidth: "880px", margin: "40px auto 0", padding: "0 20px" }}>
      <div
        style={{
          background: "white",
          borderRadius: "16px",
          padding: "40px",
          borderTop: "4px solid #FFDF00",
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: "36px", marginBottom: "14px" }}>📚</div>
        <h2 style={{ fontSize: "24px", fontWeight: 700, color: "#002776", marginBottom: "14px", maxWidth: "600px" }}>
          Sua vez de estar no palco da Bienal
        </h2>
        <p style={{ fontSize: "14px", lineHeight: 1.7, color: "#444", maxWidth: "600px", margin: 0 }}>
          Autores Premium+ Nacional garantem 16 horas de participação, em até 4 Bienais do Livro de 2027 — pra lançar
          sua obra, bater um papo com leitores, fazer sessão de autógrafos ou simplesmente se apresentar pra
          quem passa pelo estande do coletivo. É a chance de sair da tela e se conectar de verdade com quem lê
          você.
        </p>
        <p style={{ fontSize: "11px", lineHeight: 1.6, color: "#999", maxWidth: "600px", margin: "16px 0 0" }}>
          *A participação de 16 horas está condicionada à disponibilidade, programação e regras da respectiva
          Bienal. Os descontos e benefícios em eventos serão aplicados conforme os pacotes e condições vigentes
          no momento da contratação.
        </p>
      </div>
    </div>
  );
}

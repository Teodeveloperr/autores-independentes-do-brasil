import Link from "next/link";

/** Alternância entre as duas entradas restritas: administrador (/admin) e equipe (/equipe). Cada uma pede o seu login. */
export default function SeletorAcesso({ ativo }: { ativo: "admin" | "equipe" }) {
  const aba = (selecionada: boolean): React.CSSProperties => ({
    flex: 1,
    textAlign: "center",
    padding: "9px 10px",
    fontSize: "13px",
    fontWeight: 700,
    borderRadius: "6px",
    background: selecionada ? "#002776" : "transparent",
    color: selecionada ? "white" : "#002776",
  });
  return (
    <nav aria-label="Tipo de acesso" style={{ display: "flex", gap: "4px", padding: "4px", background: "#EEF1F8", borderRadius: "8px" }}>
      <Link href="/admin" aria-current={ativo === "admin" ? "page" : undefined} style={aba(ativo === "admin")}>
        Administrador
      </Link>
      <Link href="/equipe" aria-current={ativo === "equipe" ? "page" : undefined} style={aba(ativo === "equipe")}>
        Equipe
      </Link>
    </nav>
  );
}

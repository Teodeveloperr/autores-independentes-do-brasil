import { EDITAL_PREMIO_NACIONAL, EDITAL_PREMIO_NACIONAL_TITULOS } from "@/lib/premioNacionalEdital";

// Texto integral do Edital nº 01/2027 (lib/premioNacionalEdital.ts, gerado do documento oficial da organização).
export default function Regulamento() {
  const [numero, titulo, organizador, tipo] = EDITAL_PREMIO_NACIONAL_TITULOS;
  return (
    <article style={{ fontSize: "14px", lineHeight: 1.7, color: "#333" }}>
      <header style={{ textAlign: "center", marginBottom: "24px" }}>
        <p style={{ margin: 0, fontWeight: 700, color: "#002776" }}>{numero}</p>
        <h2 style={{ fontSize: "20px", fontWeight: 700, color: "#002776", margin: "6px 0" }}>{titulo}</h2>
        <p style={{ margin: 0, fontWeight: 600 }}>{organizador}</p>
        <p style={{ margin: "4px 0 0", color: "#666" }}>{tipo}</p>
      </header>
      {EDITAL_PREMIO_NACIONAL.map((secao) => (
        <section key={secao.numero} style={{ marginBottom: "22px" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "#002776", margin: "0 0 8px" }}>
            {secao.numero}. {secao.titulo}
          </h3>
          {agrupar(secao.blocos).map((grupo, i) =>
            grupo.tipo === "li" ? (
              <ul key={i} style={{ margin: "0 0 10px", paddingLeft: "22px" }}>
                {grupo.textos.map((t, j) => (
                  <li key={j}>{t}</li>
                ))}
              </ul>
            ) : (
              grupo.textos.map((t, j) => (
                <p key={`${i}-${j}`} style={{ margin: "0 0 10px" }}>
                  {t}
                </p>
              ))
            )
          )}
        </section>
      ))}
    </article>
  );
}

function agrupar(blocos: Array<{ tipo: "p" | "li"; texto: string }>): Array<{ tipo: "p" | "li"; textos: string[] }> {
  const grupos: Array<{ tipo: "p" | "li"; textos: string[] }> = [];
  for (const b of blocos) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.tipo === b.tipo) ultimo.textos.push(b.texto);
    else grupos.push({ tipo: b.tipo, textos: [b.texto] });
  }
  return grupos;
}

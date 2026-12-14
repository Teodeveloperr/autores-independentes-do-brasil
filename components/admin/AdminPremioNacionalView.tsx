"use client";

import { useMemo, useState, useTransition } from "react";
import { baixarCsv } from "@/lib/csv";
import { PREMIO_NACIONAL_GENEROS } from "@/lib/premioNacional";
import { gerarLinkManuscritoPremioNacional } from "@/app/admin/actions";
import type { InscricaoPremioNacionalRow } from "./types";

const card: React.CSSProperties = { background: "white", borderRadius: "10px", padding: "20px" };
const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const PAGAMENTO_ROTULO: Record<string, { texto: string; cor: string }> = {
  aguardando: { texto: "Aguardando pagamento", cor: "#666" },
  pago: { texto: "Pago ✅", cor: "#009B3A" },
  cancelado: { texto: "Cancelado", cor: "#999" },
  estornado: { texto: "Estornado", cor: "#C0392B" },
};

function pagamentoTexto(i: Pick<InscricaoPremioNacionalRow, "formaPagamento" | "pagamentoStatus">): string {
  return `${i.formaPagamento === "pix" ? "Pix" : "Cartão"}: ${PAGAMENTO_ROTULO[i.pagamentoStatus]?.texto ?? i.pagamentoStatus}`;
}

function repasseTexto(i: InscricaoPremioNacionalRow): string | null {
  if (i.pagamentoStatus !== "pago" && i.pagamentoStatus !== "estornado") return null;
  if (i.repasseStatus === "transferido") return `Repassado ao Instituto${i.repasseEm ? ` em ${dataHora(i.repasseEm)}` : ""}`;
  if (i.repasseStatus === "erro") return `Repasse com erro: ${i.repasseErro ?? "ver o log"}`;
  if (i.repasseStatus === "cancelado") return "Repasse cancelado";
  return i.disponivelEm ? "Repasse na fila (sai no próximo ciclo)" : "Repasse aguarda a liberação do saldo na Asaas";
}

function dataHora(d: Date): string {
  return new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

// Inscrições do 1º Prêmio de Literatura Nacional Independente (Edital nº 01/2027, formulário público em /premio-nacional).
// O manuscrito de cada inscrição paga chega por e-mail à organização; aqui dá para baixá-lo de novo (link novo, válido por 90 dias).
export default function AdminPremioNacionalView({ inscricoes: todas }: { inscricoes: InscricaoPremioNacionalRow[] }) {
  const [genero, setGenero] = useState("");
  const [pagamento, setPagamento] = useState("");
  const [busca, setBusca] = useState("");
  const [soConferir, setSoConferir] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [, iniciar] = useTransition();

  const efetivas = useMemo(() => todas.filter((i) => i.pagamentoStatus === "pago"), [todas]);
  const aguardando = todas.filter((i) => i.pagamentoStatus === "aguardando").length;
  const conferir = efetivas.filter((i) => i.conferirManual).length;
  const pixPagas = efetivas.filter((i) => i.formaPagamento === "pix").length;
  const cartaoPagas = efetivas.filter((i) => i.formaPagamento === "cartao").length;
  const arrecadado = efetivas.reduce((s, i) => s + (i.valorCentavos ?? 0), 0);
  const repassado = todas.filter((i) => i.repasseStatus === "transferido").reduce((s, i) => s + (i.repasseValorCentavos ?? 0), 0);
  const aRepassar = todas
    .filter((i) => i.pagamentoStatus === "pago" && i.repasseStatus !== "transferido" && i.repasseStatus !== "cancelado")
    .reduce((s, i) => s + (i.repasseValorCentavos ?? 0), 0);

  const porGenero = useMemo(() => {
    const m = new Map<string, number>(PREMIO_NACIONAL_GENEROS.map((g) => [g, 0]));
    for (const i of efetivas) m.set(i.genero, (m.get(i.genero) ?? 0) + 1);
    return [...m.entries()];
  }, [efetivas]);

  const termo = busca.trim().toLowerCase();
  const lista = todas.filter(
    (i) =>
      (!genero || i.genero === genero) &&
      (!pagamento || i.pagamentoStatus === pagamento) &&
      (!soConferir || i.conferirManual) &&
      (!termo || [i.nome, i.nomeArtistico, i.email, i.titulo].some((t) => t.toLowerCase().includes(termo)))
  );

  function baixar(id: string) {
    setAviso("");
    iniciar(async () => {
      const r = await gerarLinkManuscritoPremioNacional(id);
      if (r.error || !r.url) return setAviso(r.error ?? "Não foi possível gerar o link.");
      window.open(r.url, "_blank", "noopener");
    });
  }

  function exportar() {
    baixarCsv(
      "inscricoes-premio-nacional.csv",
      ["Nº", "Data", "Nome completo", "Nome artístico", "E-mail", "Telefone", "Cidade", "UF", "Título", "Gênero", "Coautores", "Caracteres", "Conferir", "SHA-256", "Pagamento", "Valor", "Repasse"],
      lista.map((i) => [
        i.numero, dataHora(i.createdAt), i.nome, i.nomeArtistico, i.email, i.telefone, i.cidade, i.uf, i.titulo, i.genero, i.coautoria ? (i.coautores ?? "sim") : "",
        i.caracteres ?? "", i.conferirManual ? (i.conferirMotivo ?? "sim") : "", i.manuscritoSha256 ?? "", pagamentoTexto(i), i.valorCentavos != null ? reais(i.valorCentavos) : "", repasseTexto(i) ?? "",
      ])
    );
  }

  return (
    <div>
      <h1 style={{ fontSize: "26px", fontWeight: 700, color: "#002776", marginBottom: "20px" }}>Prêmio Nacional Independente 2027</h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "20px" }}>
        {[
          ["Inscrições pagas", efetivas.length],
          ["Pagas no Pix", pixPagas],
          ["Pagas no cartão", cartaoPagas],
          ["Aguardando pagamento", aguardando],
          ["Conferir extensão", conferir],
          ["Arrecadado", reais(arrecadado)],
          ["Repassado ao Instituto", reais(repassado)],
          ["A repassar ao Instituto", reais(aRepassar)],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} style={card}>
            <div style={{ fontSize: "32px", fontWeight: 700, color: "#002776" }}>{valor}</div>
            <div style={{ fontSize: "13px", color: "#666" }}>{rotulo}</div>
          </div>
        ))}
      </div>

      <div style={{ ...card, marginBottom: "20px" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, color: "#002776", marginBottom: "12px" }}>Por gênero</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "8px 24px" }}>
          {porGenero.map(([nome, qtd]) => (
            <div key={nome} style={{ display: "flex", justifyContent: "space-between", fontSize: "14px", borderBottom: "1px solid #EEE", padding: "6px 0" }}>
              <span>{nome}</span>
              <b>{qtd}</b>
            </div>
          ))}
        </div>
        <p style={{ fontSize: "12px", color: "#666", margin: "12px 0 0" }}>
          Conta só as inscrições pagas. O manuscrito chega por e-mail à organização e fica guardado até 31/07/2027. De cada pagamento, 90% vai por Pix para o Instituto
          quando a Asaas libera o saldo (Pix: na hora; cartão: cerca de 32 dias) e 10% fica com a plataforma. Inscrições com extensão fora de 120 mil a 600 mil caracteres
          são recusadas antes do pagamento; as marcadas &quot;Conferir&quot; passaram porque a contagem não foi possível ou ficou perto do limite (PDF).
        </p>
      </div>

      <div style={card}>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "16px", alignItems: "center" }}>
          <input type="search" value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar por nome, e-mail ou título" style={{ flex: "1 1 240px", padding: "10px 12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "14px" }} />
          <select value={genero} onChange={(ev) => setGenero(ev.target.value)} style={{ padding: "10px 12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "14px" }}>
            <option value="">Todos os gêneros</option>
            {PREMIO_NACIONAL_GENEROS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <select value={pagamento} onChange={(ev) => setPagamento(ev.target.value)} style={{ padding: "10px 12px", border: "1px solid #CFCFCF", borderRadius: "6px", fontSize: "14px" }}>
            <option value="">Todos os pagamentos</option>
            {Object.entries(PAGAMENTO_ROTULO).map(([chave, r]) => (
              <option key={chave} value={chave}>{r.texto}</option>
            ))}
          </select>
          <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "14px" }}>
            <input type="checkbox" checked={soConferir} onChange={(ev) => setSoConferir(ev.target.checked)} /> Só &quot;Conferir&quot;
          </label>
          <button onClick={exportar} disabled={lista.length === 0} style={{ background: "#009B3A", color: "white", border: "none", padding: "10px 18px", borderRadius: "6px", fontWeight: 600, fontSize: "14px" }}>
            Exportar CSV ({lista.length})
          </button>
        </div>
        {aviso && <p role="alert" style={{ color: "#B71C1C", fontSize: "13px" }}>{aviso}</p>}

        {lista.length === 0 ? (
          <p style={{ color: "#666", fontSize: "14px" }}>{efetivas.length === 0 ? "Nenhuma inscrição recebida ainda." : "Nenhuma inscrição com esse filtro."}</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#666" }}>
                  {["Nº", "Data", "Autor(a)", "Contato", "Obra", "Manuscrito", "Pagamento"].map((h) => (
                    <th key={h} style={{ padding: "8px 10px", borderBottom: "2px solid #EEE" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map((i) => (
                  <tr key={i.id} style={{ verticalAlign: "top" }}>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE" }}>{i.numero}</td>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE", whiteSpace: "nowrap" }}>{dataHora(i.createdAt)}</td>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE" }}>
                      <b>{i.nome}</b><br /><span style={{ color: "#666" }}>{i.nomeArtistico}</span><br /><span style={{ color: "#666" }}>{i.cidade}/{i.uf}</span>
                    </td>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE" }}>{i.email}<br /><span style={{ color: "#666" }}>{i.telefone}</span></td>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE", maxWidth: "280px" }}>
                      <b>{i.titulo}</b><br /><span style={{ color: "#666" }}>{i.genero}</span>
                      {i.coautoria && <div style={{ color: "#666" }}>Coautoria: {i.coautores}</div>}
                      <button type="button" onClick={() => setAberta(aberta === i.id ? null : i.id)} style={{ background: "none", border: "none", color: "#002776", textDecoration: "underline", padding: 0, fontSize: "12px", cursor: "pointer" }}>
                        {aberta === i.id ? "Ocultar sinopse e biografia" : "Ver sinopse e biografia"}
                      </button>
                      {aberta === i.id && (
                        <div style={{ marginTop: "6px", fontSize: "12px", color: "#444", whiteSpace: "pre-wrap" }}>
                          <b>Sinopse</b>{"\n"}{i.sinopse}{"\n\n"}<b>Biografia</b>{"\n"}{i.biografia}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE" }}>
                      {i.caracteres != null ? `${i.caracteres.toLocaleString("pt-BR")} caracteres` : "extensão não contada"}
                      {i.conferirManual && <div style={{ color: "#A87900", fontWeight: 600, fontSize: "12px" }} title={i.conferirMotivo ?? undefined}>⚠ Conferir</div>}
                      {i.pagamentoStatus === "pago" && (
                        <button type="button" onClick={() => baixar(i.id)} style={{ display: "block", marginTop: "4px", background: "#002776", color: "white", border: "none", padding: "5px 10px", borderRadius: "4px", fontSize: "12px", cursor: "pointer" }}>
                          Baixar manuscrito
                        </button>
                      )}
                    </td>
                    <td style={{ padding: "8px 10px", borderBottom: "1px solid #EEE" }}>
                      <span style={{ color: PAGAMENTO_ROTULO[i.pagamentoStatus]?.cor ?? "#666", fontWeight: 600 }}>{pagamentoTexto(i)}</span>
                      {i.valorCentavos != null && <div style={{ color: "#666" }}>{reais(i.valorCentavos)}</div>}
                      {repasseTexto(i) && <div style={{ fontSize: "11px", color: i.repasseStatus === "erro" ? "#C0392B" : "#666", marginTop: "2px" }}>{repasseTexto(i)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

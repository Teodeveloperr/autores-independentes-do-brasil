"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { brl } from "@/lib/format";
import { baixarCsv, reais } from "@/lib/csv";
import { valorRepasseCentavos, valorRepasseCentavosLiquido } from "@/lib/plans";
import { ehEbook } from "@/lib/ebook";
import { reconciliarReceita, atualizarValoresLiquidos, registrarCobrancaFaltante, type CobrancaFaltante } from "@/app/admin/actions";
import AdminParceiroPremiumPlus from "./AdminParceiroPremiumPlus";
import type { OrderComReceita, SubscriptionPaymentRow } from "./types";

// Repasse real (já transferido) ou, na falta dele, a melhor estimativa disponível: com
// base no valor líquido real da Asaas quando já confirmado, ou no valor bruto quando ainda não.
function repasseDoPedido(p: OrderComReceita): number {
  if (p.repasseValorCentavos != null) return p.repasseValorCentavos;
  if (p.valorLiquidoCentavos != null) {
    return valorRepasseCentavosLiquido(p.author.plano, p.valorCentavos, p.freteCentavos ?? 0, p.valorLiquidoCentavos);
  }
  return valorRepasseCentavos(p.author.plano, p.valorCentavos, p.freteCentavos ?? 0);
}

// Comissão real da plataforma nesse pedido: o que sobra depois do repasse (real ou
// estimado) sobre o valor líquido real recebido (ou bruto, se ainda não confirmado).
function comissaoDoPedido(p: OrderComReceita): number {
  const totalLinha = p.valorLiquidoCentavos ?? p.valorCentavos + (p.freteCentavos ?? 0);
  return totalLinha - repasseDoPedido(p);
}

const TIPO_LABEL: Record<string, string> = { assinatura: "Assinatura", venda: "Venda de livro" };

function mesChave(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

function mesLabel(chave: string) {
  const [ano, mes] = chave.split("-").map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

function dataLabel(data: Date) {
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

type EntradaReceita = {
  id: string;
  data: Date;
  tipo: "Assinatura" | "Venda de livro" | "Venda de e-book";
  descricao: string;
  valorCentavos: number;
  disponivel: boolean;
};

// Uma assinatura parcelada no cartão gera uma linha de receita por parcela (até 12, todas
// com a mesma descrição "autor — plano") — sem agrupar, a lista de entradas do mês fica
// enorme. Agrupa as entradas de Assinatura que compartilham a mesma descrição numa única
// linha recolhível; quando só existe uma parcela naquele mês, mostra normal, sem seta.
type GrupoReceita = { chave: string; descricao: string; parcelas: EntradaReceita[] };

function agruparEntradas(entradas: EntradaReceita[]): (EntradaReceita | GrupoReceita)[] {
  const indicePorChave = new Map<string, number>();
  const linhas: (EntradaReceita | GrupoReceita)[] = [];
  for (const e of entradas) {
    if (e.tipo !== "Assinatura") {
      linhas.push(e);
      continue;
    }
    const chave = e.descricao;
    const indice = indicePorChave.get(chave);
    if (indice === undefined) {
      indicePorChave.set(chave, linhas.length);
      linhas.push({ chave, descricao: chave, parcelas: [e] });
    } else {
      (linhas[indice] as GrupoReceita).parcelas.push(e);
    }
  }
  return linhas;
}

function ehGrupo(linha: EntradaReceita | GrupoReceita): linha is GrupoReceita {
  return "parcelas" in linha;
}

function LinhaEntrada({ e }: { e: EntradaReceita }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", fontSize: "13px", padding: "10px 0", borderBottom: "1px solid #F0F0F0" }}>
      <span style={{ color: "#999", flexShrink: 0, width: "80px" }}>{dataLabel(e.data)}</span>
      <span
        style={{
          fontSize: "11px",
          fontWeight: 700,
          padding: "2px 8px",
          borderRadius: "10px",
          flexShrink: 0,
          background: e.tipo === "Assinatura" ? "#E3F4E9" : e.tipo === "Venda de e-book" ? "#F1EBFA" : "#E9EEF9",
          color: e.tipo === "Assinatura" ? "#009B3A" : e.tipo === "Venda de e-book" ? "#6B4EAF" : "#002776",
        }}
      >
        {e.tipo}
      </span>
      <span style={{ flex: 1, color: "#262626", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.descricao}</span>
      <span
        title={e.disponivel ? "Já disponível para movimentação na Asaas" : "Confirmado, mas ainda não liberado pra movimentação na Asaas"}
        style={{ fontSize: "11px", flexShrink: 0, color: e.disponivel ? "#009B3A" : "#A87900" }}
      >
        {e.disponivel ? "✅ Disponível" : "⏳ Aguardando"}
      </span>
      <span style={{ fontWeight: 700, color: "#002776", flexShrink: 0 }}>{brl(e.valorCentavos)}</span>
    </div>
  );
}

export default function AdminReceitaView({
  pedidos,
  assinaturaPagamentos,
  saldoAsaasCentavos,
  chaveParceiroConfigurada,
}: {
  pedidos: OrderComReceita[];
  assinaturaPagamentos: SubscriptionPaymentRow[];
  saldoAsaasCentavos: number | null;
  chaveParceiroConfigurada: boolean;
}) {
  const router = useRouter();
  const meses = useMemo(() => {
    const chaves = new Set<string>();
    pedidos.forEach((p) => {
      chaves.add(mesChave(p.createdAt));
      if (p.disponivelEm) chaves.add(mesChave(p.disponivelEm));
    });
    assinaturaPagamentos.forEach((s) => {
      chaves.add(mesChave(s.createdAt));
      if (s.disponivelEm) chaves.add(mesChave(s.disponivelEm));
    });
    chaves.add(mesChave(new Date()));
    return Array.from(chaves).sort().reverse();
  }, [pedidos, assinaturaPagamentos]);

  const [mes, setMes] = useState(meses[0]);
  const [gruposAbertos, setGruposAbertos] = useState<Set<string>>(new Set());

  function toggleGrupo(chave: string) {
    setGruposAbertos((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });
  }
  const [reconciliando, startReconciliar] = useTransition();
  const [resultado, setResultado] = useState<{ faltantes: CobrancaFaltante[]; totalConferido: number } | null>(null);
  const [erroReconciliar, setErroReconciliar] = useState("");
  const [atualizandoLiquido, startAtualizarLiquido] = useTransition();
  const [resultadoLiquido, setResultadoLiquido] = useState<{ atualizados: number; falhas: number } | null>(null);
  const [erroLiquido, setErroLiquido] = useState("");
  const [registrando, startRegistrar] = useTransition();
  const [idRegistrando, setIdRegistrando] = useState<string | null>(null);
  const [errosRegistro, setErrosRegistro] = useState<Record<string, string>>({});

  function onRegistrarFaltante(id: string) {
    setIdRegistrando(id);
    setErrosRegistro((e) => ({ ...e, [id]: "" }));
    startRegistrar(async () => {
      try {
        const r = await registrarCobrancaFaltante(id);
        if (r.error) {
          setErrosRegistro((e) => ({ ...e, [id]: r.error ?? "" }));
          return;
        }
        // Some da lista de pendências e atualiza os números da tela.
        setResultado((atual) => (atual ? { ...atual, faltantes: atual.faltantes.filter((f) => f.id !== id) } : atual));
        router.refresh();
      } catch (err) {
        setErrosRegistro((e) => ({ ...e, [id]: err instanceof Error ? err.message : "Não foi possível registrar." }));
      } finally {
        setIdRegistrando(null);
      }
    });
  }

  function onReconciliar() {
    setResultado(null);
    setErroReconciliar("");
    startReconciliar(async () => {
      const r = await reconciliarReceita(mes);
      if (r.error) {
        setErroReconciliar(r.error);
        return;
      }
      setResultado({ faltantes: r.faltantes ?? [], totalConferido: r.totalConferido ?? 0 });
    });
  }

  function onAtualizarLiquido() {
    setResultadoLiquido(null);
    setErroLiquido("");
    startAtualizarLiquido(async () => {
      try {
        const r = await atualizarValoresLiquidos();
        setResultadoLiquido(r);
        if (r.atualizados > 0) {
          router.refresh();
        }
      } catch (err) {
        setErroLiquido(err instanceof Error ? err.message : "Não foi possível atualizar os valores líquidos.");
      }
    });
  }

  const dados = useMemo(() => {
    const pedidosDoMes = pedidos.filter((p) => mesChave(p.createdAt) === mes);
    const assinaturasDoMes = assinaturaPagamentos.filter((s) => mesChave(s.createdAt) === mes);

    // "Confirmado" = a Asaas já confirmou o pagamento (pode ainda não estar disponível
    // pra movimentação — cartão de crédito só libera em D+32). "Disponível" = já pode
    // ser de fato movimentado (Pix: quase imediato; cartão: só depois do D+32).
    let comissaoLivrosCentavos = 0;
    let repasseLivrosCentavos = 0;
    let vendaLivrosCentavos = 0;
    let comissaoLivrosAguardandoCentavos = 0;
    let ebookCount = 0;
    let ebookVendaCentavos = 0;
    let ebookComissaoCentavos = 0;
    for (const p of pedidosDoMes) {
      const comissao = comissaoDoPedido(p);
      if (ehEbook(p.formato)) {
        ebookCount++;
        ebookVendaCentavos += p.valorCentavos;
        ebookComissaoCentavos += comissao;
      }
      comissaoLivrosCentavos += comissao;
      repasseLivrosCentavos += repasseDoPedido(p);
      vendaLivrosCentavos += p.valorCentavos + (p.freteCentavos ?? 0);
      if (!p.disponivelEm) comissaoLivrosAguardandoCentavos += comissao;
    }

    // "Liquidada nesse mês" conta pelo mês em que a Asaas LIBEROU o dinheiro, qualquer que seja
    // o mês da venda: um cartão pago em setembro e liberado em outubro entra aqui em outubro.
    const comissaoLivrosLiquidadaNoMesCentavos = pedidos
      .filter((p) => p.disponivelEm && mesChave(p.disponivelEm) === mes)
      .reduce((sum, p) => sum + comissaoDoPedido(p), 0);

    // Usa o valor líquido (já descontada a tarifa da Asaas) quando disponível — pagamentos
    // registrados antes dessa informação existir caem no valor bruto como aproximação.
    const assinaturasCentavos = assinaturasDoMes.reduce((sum, s) => sum + (s.valorLiquidoCentavos ?? s.valorCentavos), 0);
    const assinaturasLiquidadasNoMesCentavos = assinaturaPagamentos
      .filter((s) => s.disponivelEm && mesChave(s.disponivelEm) === mes)
      .reduce((sum, s) => sum + (s.valorLiquidoCentavos ?? s.valorCentavos), 0);
    const assinaturasAguardandoCentavos = assinaturasDoMes
      .filter((s) => !s.disponivelEm)
      .reduce((sum, s) => sum + (s.valorLiquidoCentavos ?? s.valorCentavos), 0);

    const entradas: EntradaReceita[] = [
      ...pedidosDoMes.map((p) => ({
        id: p.id,
        data: p.createdAt,
        tipo: ehEbook(p.formato) ? ("Venda de e-book" as const) : ("Venda de livro" as const),
        descricao: `${p.livro} — ${p.comprador}`,
        valorCentavos: comissaoDoPedido(p),
        disponivel: Boolean(p.disponivelEm),
      })),
      ...assinaturasDoMes.map((s) => ({
        id: s.id,
        data: s.createdAt,
        tipo: "Assinatura" as const,
        descricao: `${s.author.nome} — ${s.plano}`,
        valorCentavos: s.valorLiquidoCentavos ?? s.valorCentavos,
        disponivel: Boolean(s.disponivelEm),
      })),
    ].sort((a, b) => b.data.getTime() - a.data.getTime());

    const totalConfirmadoCentavos = comissaoLivrosCentavos + assinaturasCentavos;
    const totalDisponivelCentavos = comissaoLivrosLiquidadaNoMesCentavos + assinaturasLiquidadasNoMesCentavos;
    const totalAguardandoCentavos = comissaoLivrosAguardandoCentavos + assinaturasAguardandoCentavos;

    return {
      pedidosCount: pedidosDoMes.length,
      ebookCount,
      ebookVendaCentavos,
      ebookComissaoCentavos,
      assinaturasCount: assinaturasDoMes.length,
      vendaLivrosCentavos,
      comissaoLivrosCentavos,
      repasseLivrosCentavos,
      assinaturasCentavos,
      totalReceitaCentavos: totalConfirmadoCentavos,
      totalDisponivelCentavos,
      totalAguardandoCentavos,
      entradas,
    };
  }, [pedidos, assinaturaPagamentos, mes]);

  const linhasReceita = useMemo(() => agruparEntradas(dados.entradas), [dados.entradas]);

  function onExportar() {
    baixarCsv(
      `receita-${mes}.csv`,
      ["Data", "Tipo", "Descrição", "Valor da plataforma (R$)", "Situação"],
      dados.entradas.map((e) => [dataLabel(e.data), e.tipo, e.descricao, reais(e.valorCentavos), e.disponivel ? "Disponível" : "Aguardando liquidação"])
    );
  }

  return (
    <div>
      <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#002776", marginBottom: "8px" }}>Receita</h2>
      <p style={{ fontSize: "13px", color: "#666", marginBottom: "20px" }}>
        Receita da plataforma: comissão sobre vendas de livro + assinaturas de autores, por mês.
      </p>

      <div style={{ background: "white", borderRadius: "10px", padding: "20px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>🏦 Saldo em conta na Asaas (agora)</div>
          {saldoAsaasCentavos != null ? (
            <div style={{ fontSize: "28px", fontWeight: 700, color: "#009B3A" }}>{brl(saldoAsaasCentavos)}</div>
          ) : (
            <div style={{ fontSize: "13px", color: "#C0392B" }}>Não foi possível buscar o saldo na Asaas agora.</div>
          )}
        </div>
        <div style={{ fontSize: "11px", color: "#999", maxWidth: "320px", textAlign: "right" }}>
          Valor real, o mesmo do dashboard da Asaas — já descontado tudo que saiu da conta
          (repasses já feitos, tarifas, etc). Os cards abaixo são receita apurada por mês,
          não o saldo em si.
        </div>
      </div>

      <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", marginBottom: "12px" }}>
        <select
          value={mes}
          onChange={(e) => { setMes(e.target.value); setResultado(null); setErroReconciliar(""); }}
          style={{ padding: "8px 14px", borderRadius: "6px", border: "1px solid #DDD", fontSize: "13px", fontWeight: 600, textTransform: "capitalize" }}
        >
          {meses.map((m) => (
            <option key={m} value={m} style={{ textTransform: "capitalize" }}>
              {mesLabel(m)}
            </option>
          ))}
        </select>
        <button
          onClick={onReconciliar}
          disabled={reconciliando}
          style={{ background: "white", border: "1px solid #002776", color: "#002776", padding: "8px 16px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, opacity: reconciliando ? 0.7 : 1 }}
        >
          {reconciliando ? "Reconciliando..." : "🔄 Reconciliar com a Asaas"}
        </button>
        <button
          onClick={onAtualizarLiquido}
          disabled={atualizandoLiquido}
          style={{ background: "white", border: "1px solid #002776", color: "#002776", padding: "8px 16px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, opacity: atualizandoLiquido ? 0.7 : 1 }}
        >
          {atualizandoLiquido ? "Atualizando..." : "💧 Atualizar valores líquidos e disponibilidade"}
        </button>
        <button
          onClick={onExportar}
          disabled={dados.entradas.length === 0}
          style={{ background: "white", border: "1px solid #009B3A", color: "#009B3A", padding: "8px 16px", borderRadius: "6px", fontSize: "13px", fontWeight: 600, opacity: dados.entradas.length === 0 ? 0.5 : 1 }}
        >
          📥 Exportar mês (CSV)
        </button>
      </div>

      {erroReconciliar && (
        <div style={{ color: "#C0392B", fontSize: "13px", background: "#FDEDEC", padding: "10px 14px", borderRadius: "6px", marginBottom: "20px" }}>
          {erroReconciliar}
        </div>
      )}

      {erroLiquido && (
        <div style={{ color: "#C0392B", fontSize: "13px", background: "#FDEDEC", padding: "10px 14px", borderRadius: "6px", marginBottom: "20px" }}>
          {erroLiquido}
        </div>
      )}

      {resultadoLiquido && (
        <div style={{ background: "white", borderRadius: "10px", padding: "20px", marginBottom: "24px", fontSize: "13px" }}>
          {resultadoLiquido.atualizados > 0 && (
            <div style={{ color: "#009B3A" }}>
              ✅ {resultadoLiquido.atualizados} pagamento{resultadoLiquido.atualizados === 1 ? "" : "s"} atualizado{resultadoLiquido.atualizados === 1 ? "" : "s"} com o valor líquido da Asaas.
            </div>
          )}
          {resultadoLiquido.falhas > 0 && (
            <div style={{ color: "#A87900", marginTop: resultadoLiquido.atualizados > 0 ? "8px" : 0 }}>
              ⚠️ {resultadoLiquido.falhas} pagamento{resultadoLiquido.falhas === 1 ? "" : "s"} não encontrado{resultadoLiquido.falhas === 1 ? "" : "s"} ou sem valor líquido disponível na Asaas.
            </div>
          )}
          {resultadoLiquido.atualizados === 0 && resultadoLiquido.falhas === 0 && (
            <div style={{ color: "#666" }}>Todos os pagamentos já têm valor líquido registrado.</div>
          )}
        </div>
      )}

      {resultado && (
        <div style={{ background: "white", borderRadius: "10px", padding: "20px", marginBottom: "24px" }}>
          {resultado.faltantes.length === 0 ? (
            <div style={{ color: "#009B3A", fontSize: "13px" }}>
              ✅ Conferido {resultado.totalConferido} cobrança{resultado.totalConferido === 1 ? "" : "s"} recebida{resultado.totalConferido === 1 ? "" : "s"} na Asaas nesse mês — tudo bate com o que está gravado aqui.
            </div>
          ) : (
            <>
              <div style={{ color: "#C0392B", fontSize: "13px", fontWeight: 700, marginBottom: "12px" }}>
                ⚠️ {resultado.faltantes.length} cobrança{resultado.faltantes.length === 1 ? "" : "s"} recebida{resultado.faltantes.length === 1 ? "" : "s"} na Asaas mas sem registro aqui (de {resultado.totalConferido} conferidas):
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {resultado.faltantes.map((f) => (
                  <div key={f.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", fontSize: "13px", padding: "8px 0", borderBottom: "1px solid #F0F0F0", flexWrap: "wrap" }}>
                    <span>
                      {TIPO_LABEL[f.tipo] ?? f.tipo} · {f.paymentDate ?? "—"} · {f.status} · <span style={{ fontFamily: "monospace", fontSize: "12px", color: "#666" }}>{f.id}</span>
                    </span>
                    <span style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700 }}>{brl(f.valorCentavos)}</span>
                      <a href={f.invoiceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#002776", fontWeight: 600 }}>
                        Ver na Asaas ↗
                      </a>
                      {f.tipo === "assinatura" && (
                        <button
                          type="button"
                          onClick={() => onRegistrarFaltante(f.id)}
                          disabled={registrando}
                          style={{ background: "#009B3A", color: "white", padding: "6px 14px", borderRadius: "6px", fontSize: "12px", fontWeight: 700, opacity: registrando ? 0.6 : 1 }}
                        >
                          {idRegistrando === f.id ? "Registrando..." : "Registrar"}
                        </button>
                      )}
                    </span>
                    {errosRegistro[f.id] && (
                      <span style={{ flexBasis: "100%", color: "#C0392B", fontSize: "12px" }}>{errosRegistro[f.id]}</span>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "20px", marginBottom: "20px" }}>
        <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
          <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>✅ Receita já liquidada nesse mês</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#009B3A" }}>{brl(dados.totalDisponivelCentavos)}</div>
          <div style={{ fontSize: "11px", color: "#999", marginTop: "4px" }}>
            Dinheiro que a Asaas liberou durante o mês, mesmo de vendas de meses anteriores. Pix: quase na hora. Cartão: só depois de ~32 dias (D+32). Não é o saldo em conta — não desconta repasses já pagos.
          </div>
        </div>
        <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
          <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>⏳ Confirmado, aguardando liquidação</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#A87900" }}>{brl(dados.totalAguardandoCentavos)}</div>
          <div style={{ fontSize: "11px", color: "#999", marginTop: "4px" }}>Vendas e assinaturas deste mês já pagas pelo cliente, mas que a Asaas ainda não liberou pra saque/transferência.</div>
        </div>
      </div>

      <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "20px", marginBottom: "28px" }}>
        <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
          <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>💰 Total confirmado (comissão + assinaturas líquidas)</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{brl(dados.totalReceitaCentavos)}</div>
        </div>
        <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
          <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>📚 Comissão real sobre vendas ({dados.pedidosCount} pedido{dados.pedidosCount === 1 ? "" : "s"})</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{brl(dados.comissaoLivrosCentavos)}</div>
          <div style={{ fontSize: "11px", color: "#999", marginTop: "4px" }}>Já descontada a tarifa da Asaas na cobrança</div>
        </div>
        <div style={{ background: "white", borderRadius: "10px", padding: "20px" }}>
          <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>✍️ Assinaturas líquidas ({dados.assinaturasCount} pagamento{dados.assinaturasCount === 1 ? "" : "s"})</div>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#002776" }}>{brl(dados.assinaturasCentavos)}</div>
          <div style={{ fontSize: "11px", color: "#999", marginTop: "4px" }}>Já descontada a tarifa da Asaas</div>
        </div>
      </div>

      <div style={{ background: "white", borderRadius: "10px", padding: "24px" }}>
        <div style={{ fontWeight: 700, color: "#002776", marginBottom: "16px" }}>Detalhamento de vendas de livro</div>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#666" }}>Total vendido (livros + frete)</span>
            <span style={{ fontWeight: 600 }}>{brl(dados.vendaLivrosCentavos)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#666" }}>Repassado aos autores</span>
            <span style={{ fontWeight: 600 }}>{brl(dados.repasseLivrosCentavos)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #F0F0F0", paddingTop: "10px" }}>
            <span style={{ color: "#666" }}>Comissão real da plataforma</span>
            <span style={{ fontWeight: 700, color: "#002776" }}>{brl(dados.comissaoLivrosCentavos)}</span>
          </div>
          <div style={{ fontSize: "11px", color: "#999" }}>
            Já descontada a tarifa da Asaas na cobrança — pode ser um pouco menor que o percentual nominal do plano do autor.
          </div>
          <div style={{ borderTop: "1px solid #F0F0F0", paddingTop: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#666" }}>Dos quais e-books ({dados.ebookCount} pedido{dados.ebookCount === 1 ? "" : "s"}, sem frete)</span>
              <span style={{ fontWeight: 600 }}>{brl(dados.ebookVendaCentavos)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "#666" }}>Comissão da plataforma sobre e-books</span>
              <span style={{ fontWeight: 700, color: "#6B4EAF" }}>{brl(dados.ebookComissaoCentavos)}</span>
            </div>
          </div>
        </div>
      </div>

      <AdminParceiroPremiumPlus
        pagamentos={assinaturaPagamentos}
        doMes={assinaturaPagamentos.filter((p) => (p.plano === "Autor Premium+" || p.plano === "Autor Premium+ Nacional") && mesChave(p.createdAt) === mes)}
        rotuloMes={mesLabel(mes)}
        chaveConfigurada={chaveParceiroConfigurada}
      />

      <div style={{ background: "white", borderRadius: "10px", padding: "24px", marginTop: "24px" }}>
        <div style={{ fontWeight: 700, color: "#002776", marginBottom: "16px" }}>Entradas de receita do mês</div>
        {dados.entradas.length === 0 ? (
          <div style={{ fontSize: "13px", color: "#666" }}>Nenhuma entrada de receita nesse mês.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {linhasReceita.map((linha) => {
              if (!ehGrupo(linha)) {
                return <LinhaEntrada key={`${linha.tipo}-${linha.id}`} e={linha} />;
              }
              if (linha.parcelas.length === 1) {
                return <LinhaEntrada key={linha.chave} e={linha.parcelas[0]} />;
              }
              const aberto = gruposAbertos.has(linha.chave);
              const totalCentavos = linha.parcelas.reduce((sum, p) => sum + p.valorCentavos, 0);
              const disponiveis = linha.parcelas.filter((p) => p.disponivel).length;
              const maisRecente = linha.parcelas[0].data;
              return (
                <div key={linha.chave}>
                  <div
                    onClick={() => toggleGrupo(linha.chave)}
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", fontSize: "13px", padding: "10px 0", borderBottom: "1px solid #F0F0F0", cursor: "pointer" }}
                  >
                    <span style={{ color: "#999", flexShrink: 0, width: "18px" }}>{aberto ? "▾" : "▸"}</span>
                    <span style={{ color: "#999", flexShrink: 0, width: "80px" }}>{dataLabel(maisRecente)}</span>
                    <span style={{ fontSize: "11px", fontWeight: 700, padding: "2px 8px", borderRadius: "10px", flexShrink: 0, background: "#E3F4E9", color: "#009B3A" }}>
                      Assinatura
                    </span>
                    <span style={{ flex: 1, color: "#262626", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {linha.descricao} · {linha.parcelas.length}x parcelas
                    </span>
                    <span style={{ fontSize: "11px", flexShrink: 0, color: "#666" }}>
                      {disponiveis}/{linha.parcelas.length} disponíveis
                    </span>
                    <span style={{ fontWeight: 700, color: "#002776", flexShrink: 0 }}>{brl(totalCentavos)}</span>
                  </div>
                  {aberto && (
                    <div style={{ paddingLeft: "26px" }}>
                      {linha.parcelas.map((p) => (
                        <LinhaEntrada key={p.id} e={p} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { iniciarAssinatura, type AssinarState } from "@/app/assinatura/actions";
import { PLANOS_PAGOS, ehPlanoPagamentoUnico, DESCONTO_PLANO_UNICO_ATE_PARCELAS, DESCONTO_PLANO_UNICO_PERCENTUAL, valorPlanoUnicoCentavos, CICLO_MESES, valorCicloCentavos, parcelasDisponiveisPlano, PARCELAS_MAX_PLANO_UNICO, descontoPlanoPercentual, valorPlanoPorMetodoCentavos, PREMIUM_PLUS_OFERTA_NOME, type CicloAssinatura, type MetodoPagamentoPlano } from "@/lib/plans";
import OpcoesPagamentoPremiumPlus, { rotuloConfirmarPremiumPlus } from "./OpcoesPagamentoPremiumPlus";
import OpcoesPagamentoNacional, { rotuloConfirmarNacional } from "./OpcoesPagamentoNacional";
import { buscarEnderecoPorCep } from "@/lib/cep";
import AssinaturaPremiumPopup from "./AssinaturaPremiumPopup";

import { brlMilhar as brl } from "@/lib/format";

type AbaPlanos = "autores" | "editoras";
const ABAS: { id: AbaPlanos; label: string }[] = [
  { id: "autores", label: "Planos autores" },
  { id: "editoras", label: "Planos editoras" },
];

const DIAS_AVISO_RENOVACAO_PARCELADO = 15;

function estaPertoDeVencer(planoParceladoAte: Date | null): boolean {
  if (!planoParceladoAte) return false;
  return planoParceladoAte.getTime() - Date.now() < DIAS_AVISO_RENOVACAO_PARCELADO * 24 * 60 * 60 * 1000;
}

function PlanoPagoCard({
  slug,
  ciclo,
  destaqueLabel,
  elevado,
  recursos,
  isLoggedIn,
  planoAtual,
  planoParceladoAte,
}: {
  slug: "essencial" | "premium" | "premiumNacional" | "premiumPlus" | "premiumPlusNacional" | "editoraParceira" | "editoraPremium";
  ciclo: CicloAssinatura;
  destaqueLabel?: string;
  elevado?: boolean;
  recursos: string[];
  isLoggedIn: boolean;
  planoAtual: string;
  planoParceladoAte: Date | null;
}) {
  const [state, formAction, pending] = useActionState<AssinarState, FormData>(iniciarAssinatura, undefined);
  const [metodoEscolhido, setMetodoEscolhido] = useState<"cartao" | null>(null);
  const [metodoPP, setMetodoPP] = useState<MetodoPagamentoPlano | null>(null);
  const [parcelasEscolhidas, setParcelasEscolhidas] = useState<number | null>(null);
  const [cep, setCep] = useState("");
  const [enderecoResumo, setEnderecoResumo] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const plano = PLANOS_PAGOS[slug];
  // Premium+ só existe no ciclo anual — ignora o ciclo global (o seletor de ciclo no topo
  // não se aplica a esse card) e sempre calcula/cobra no anual.
  const unico = ehPlanoPagamentoUnico(slug);
  const ciclo2 = slug === "premiumPlus" || unico ? "anual" : ciclo;
  const meses = CICLO_MESES[ciclo2];
  const totalCiclo = valorCicloCentavos(plano, ciclo2);
  const jaAssinante = planoAtual === plano.nome;
  // Plano parcelado (sem renovação automática) perto de vencer: em vez do badge estático
  // de "plano atual", mostra o formulário de compra de novo, pra renovar.
  const parceladoPertoDeVencer = jaAssinante && estaPertoDeVencer(planoParceladoAte);
  const porMes = Math.round(totalCiclo / meses);
  // Parcelas do cartão: a pessoa escolhe de 1 até `meses`; se a seleção guardada não
  // existir mais nas opções do ciclo atual (trocou de ciclo depois de escolher), o
  // Math.min cai pro máximo válido em vez de sumir a seleção.
  const parcelasOpcoes = parcelasDisponiveisPlano(slug, ciclo2);
  const maxParcelas = unico ? (PARCELAS_MAX_PLANO_UNICO[slug] ?? 12) : meses;
  // Plano de pagamento único: começa em 6x, o máximo com desconto.
  const parcelasSelecionadas = Math.min(parcelasEscolhidas ?? (unico ? DESCONTO_PLANO_UNICO_ATE_PARCELAS : maxParcelas), maxParcelas);
  const valorParcelaCentavos = Math.round(totalCiclo / parcelasSelecionadas);
  // Oferta do Premium+ (Pix e cartão à vista): o cabeçalho do card já mostra o preço com desconto.
  const ofertaPP = slug === "premiumPlus" ? descontoPlanoPercentual("premiumPlus", "anual", "pix") : 0;
  const totalComOferta = ofertaPP > 0 ? valorPlanoPorMetodoCentavos("premiumPlus", "anual", "pix") : totalCiclo;
  const porMesComOferta = Math.round(totalComOferta / meses);

  async function onCepBlur() {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setBuscandoCep(true);
    const endereco = await buscarEnderecoPorCep(cep);
    setBuscandoCep(false);
    if (endereco) {
      setEnderecoResumo(`${endereco.logradouro}, ${endereco.bairro} - ${endereco.localidade}/${endereco.uf}`);
    }
  }

  return (
    <div
      id={slug === "premiumPlusNacional" ? "premium-plus-card" : undefined}
      style={{
        background: "white",
        color: "#262626",
        borderRadius: elevado ? "12px" : "8px",
        padding: elevado ? "38px 32px 32px" : "32px",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        border: destaqueLabel ? "3px solid #FFDF00" : undefined,
        boxShadow: elevado ? "0 12px 32px rgba(0,39,118,0.18)" : undefined,
        marginTop: elevado ? "-20px" : undefined,
        position: "relative",
      }}
    >
      {destaqueLabel && (
        <div style={{ position: "absolute", top: "-15px", left: "50%", transform: "translateX(-50%)", background: "#FFDF00", color: "#002776", fontSize: "12px", fontWeight: 700, padding: "5px 16px", borderRadius: "12px", whiteSpace: "nowrap" }}>
          {destaqueLabel}
        </div>
      )}
      <div>
        <div style={{ fontWeight: 700, fontSize: "18px", marginBottom: "8px" }}>{plano.nome}</div>
        {unico ? (
          <>
            <div style={{ fontSize: "36px", fontWeight: 700, color: "#002776" }}>{brl(valorPlanoUnicoCentavos(slug, "pix", 1))}</div>
            <p style={{ fontSize: "13px", color: "#666", marginTop: "8px" }}>
              Pix à vista ou cartão em até {DESCONTO_PLANO_UNICO_ATE_PARCELAS}x ({DESCONTO_PLANO_UNICO_PERCENTUAL}% de desconto, de {brl(totalCiclo)}). Em até {maxParcelas}x no cartão: {brl(totalCiclo)}. Pagamento único, válido por 12 meses.
            </p>
          </>
        ) : ofertaPP > 0 ? (
          <>
            <div style={{ display: "inline-block", background: "#111", color: "#FFDF00", fontSize: "12px", fontWeight: 700, padding: "4px 10px", borderRadius: "12px", marginBottom: "6px" }}>
              🖤 {PREMIUM_PLUS_OFERTA_NOME}: {ofertaPP}% OFF no Pix ou cartão à vista
            </div>
            <div style={{ fontSize: "36px", fontWeight: 700, color: "#002776" }}>
              {brl(porMesComOferta)}
              <span style={{ fontSize: "14px", fontWeight: 500, color: "#666" }}>/mês</span>
              <span style={{ fontSize: "15px", fontWeight: 500, color: "#999", textDecoration: "line-through", marginLeft: "10px" }}>{brl(porMes)}</span>
            </div>
            <p style={{ fontSize: "13px", color: "#666", marginTop: "8px" }}>
              Cobrado uma vez por ano: <strong>{brl(totalComOferta)}</strong> no Pix ou cartão à vista (de {brl(totalCiclo)}). No parcelado: {brl(totalCiclo)}.
            </p>
          </>
        ) : (
          <>
            <div style={{ fontSize: "36px", fontWeight: 700, color: "#002776" }}>
              {brl(porMes)}
              <span style={{ fontSize: "14px", fontWeight: 500, color: "#666" }}>/mês</span>
            </div>
            <p style={{ fontSize: "13px", color: "#666", marginTop: "8px" }}>
              {ciclo2 === "mensal" ? "Cobrado mensalmente" : `Cobrado a cada ${meses} meses: ${brl(totalCiclo)}`}
            </p>
          </>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "14px", flex: 1 }}>
        {recursos.map((r) => (
          <div key={r} style={{ display: "flex", gap: "8px" }}>
            ✅ {r}
          </div>
        ))}
      </div>
      {state?.error && (
        <div style={{ color: "#C0392B", fontSize: "13px", background: "#FDEDEC", padding: "10px 14px", borderRadius: "6px" }}>
          {state.error}
        </div>
      )}
      {!isLoggedIn ? (
        <Link
          href={`/cadastro?plano=${slug}&ciclo=${ciclo2}`}
          style={{ display: "block", textAlign: "center", background: destaqueLabel ? "#009B3A" : "#002776", color: "white", padding: "12px", fontWeight: 600, borderRadius: "4px", textDecoration: "none" }}
        >
          Assinar {plano.nome.replace("Autor ", "")}
        </Link>
      ) : jaAssinante && !parceladoPertoDeVencer ? (
        <div style={{ textAlign: "center", background: "#E3F4E9", color: "#009B3A", padding: "12px", fontWeight: 600, borderRadius: "4px", fontSize: "14px" }}>
          ✓ Seu plano atual
        </div>
      ) : state?.pixQrCode ? (
        <div style={{ textAlign: "center", background: "#F6F6F6", borderRadius: "6px", padding: "16px" }}>
          <p style={{ fontSize: "13px", fontWeight: 600, marginBottom: "10px" }}>Escaneie com o app do seu banco pra autorizar a cobrança automática:</p>
          {state.pixQrCode.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:image/png;base64,${state.pixQrCode.image}`} alt="QR Code Pix Automático" style={{ width: "180px", height: "180px", margin: "0 auto 10px" }} />
          )}
          <textarea
            readOnly
            value={state.pixQrCode.payload}
            onClick={(e) => e.currentTarget.select()}
            rows={3}
            style={{ width: "100%", fontSize: "11px", padding: "8px", border: "1px solid #DDD", borderRadius: "4px", resize: "none" }}
          />
          <p style={{ fontSize: "11px", color: "#666", marginTop: "10px" }}>
            Depois de autorizar, seu plano é ativado automaticamente — você pode fechar esta tela e conferir no seu painel.
          </p>
        </div>
      ) : (
        <form action={formAction}>
          {parceladoPertoDeVencer && (
            <div style={{ background: "#FEF6E7", color: "#8A6116", fontSize: "12px", padding: "10px 12px", borderRadius: "4px", marginBottom: "10px", textAlign: "center" }}>
              ⏳ Seu plano parcelado vence em breve — renove abaixo pra continuar com acesso.
            </div>
          )}
          <input type="hidden" name="planoSlug" value={slug} />
          <input type="hidden" name="ciclo" value={ciclo2} />
          {unico && (
            <OpcoesPagamentoNacional slug={slug} metodo={metodoPP} onEscolher={setMetodoPP} parcelas={parcelasSelecionadas} onParcelas={setParcelasEscolhidas} desabilitado={pending} />
          )}
          {slug === "premiumPlus" && (
            <OpcoesPagamentoPremiumPlus metodo={metodoPP} onEscolher={setMetodoPP} parcelas={parcelasSelecionadas} onParcelas={setParcelasEscolhidas} desabilitado={pending} />
          )}
          <input
            name="cpf"
            type="text"
            placeholder="Seu CPF"
            required
            style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "4px", fontSize: "13px", marginBottom: "10px" }}
          />
          {!unico && (slug === "premiumPlus" ? metodoPP === "cartao" : metodoEscolhido === "cartao") && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "10px" }}>
              <input
                name="telefone"
                type="tel"
                placeholder="Telefone"
                required
                style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "4px", fontSize: "13px" }}
              />
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  name="cep"
                  type="text"
                  placeholder="CEP"
                  required
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  onBlur={onCepBlur}
                  style={{ flex: 1, padding: "10px", border: "1px solid #DDD", borderRadius: "4px", fontSize: "13px" }}
                />
                <input
                  name="numero"
                  type="text"
                  placeholder="Número"
                  required
                  style={{ flex: 1, padding: "10px", border: "1px solid #DDD", borderRadius: "4px", fontSize: "13px" }}
                />
              </div>
              {buscandoCep && <p style={{ fontSize: "11px", color: "#999" }}>Buscando endereço...</p>}
              {enderecoResumo && <p style={{ fontSize: "11px", color: "#666" }}>{enderecoResumo}</p>}
              <input
                name="complemento"
                type="text"
                placeholder="Complemento (opcional)"
                style={{ width: "100%", padding: "10px", border: "1px solid #DDD", borderRadius: "4px", fontSize: "13px" }}
              />
            </div>
          )}
          {unico ? (
            <>
              <input type="hidden" name="metodoPagamento" value={metodoPP ?? ""} />
              <input type="hidden" name="parcelas" value={parcelasSelecionadas} />
              <button
                type="submit"
                disabled={pending || !metodoPP}
                style={{ width: "100%", background: metodoPP ? "#009B3A" : "#BBB", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", border: "none", fontSize: "14px", opacity: pending ? 0.7 : 1 }}
              >
                {pending ? "..." : rotuloConfirmarNacional(slug, metodoPP, parcelasSelecionadas)}
              </button>
            </>
          ) : slug === "premiumPlus" ? (
            <>
              <input type="hidden" name="metodoPagamento" value={metodoPP ?? ""} />
              <input type="hidden" name="parcelas" value={parcelasSelecionadas} />
              <button
                type="submit"
                disabled={pending || !metodoPP}
                style={{ width: "100%", background: metodoPP ? "#009B3A" : "#BBB", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", border: "none", fontSize: "14px", opacity: pending ? 0.7 : 1 }}
              >
                {pending ? "..." : rotuloConfirmarPremiumPlus(metodoPP, parcelasSelecionadas)}
              </button>
            </>
          ) : (
          <>
          <p style={{ fontSize: "11px", color: "#999", marginBottom: "6px" }}>
            Cartão e Pix renovam automaticamente a cada ciclo, cobrando o valor cheio.
          </p>
          <div style={{ display: "flex", gap: "8px" }}>
            {metodoEscolhido === "cartao" ? (
              <>
                <button
                  type="button"
                  onClick={() => setMetodoEscolhido(null)}
                  disabled={pending}
                  style={{ flex: "0 0 auto", background: "white", color: "#262626", padding: "12px 14px", fontWeight: 600, borderRadius: "4px", border: "1px solid #CCC", fontSize: "13px", opacity: pending ? 0.7 : 1 }}
                >
                  ← Trocar forma
                </button>
                <button
                  type="submit"
                  name="metodoPagamento"
                  value="cartao"
                  disabled={pending}
                  style={{ flex: 1, background: "#002776", color: "white", padding: "12px", fontWeight: 600, borderRadius: "4px", border: "none", fontSize: "13px", opacity: pending ? 0.7 : 1 }}
                >
                  {pending ? "..." : "Confirmar pagamento"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMetodoEscolhido("cartao")}
                  disabled={pending}
                  style={{ flex: 1, background: "#002776", color: "white", padding: "12px", fontWeight: 600, borderRadius: "4px", border: "none", fontSize: "13px", opacity: pending ? 0.7 : 1 }}
                >
                  Cartão à vista
                </button>
                <button
                  type="submit"
                  name="metodoPagamento"
                  value="pix"
                  disabled={pending}
                  style={{ flex: 1, background: destaqueLabel ? "#009B3A" : "#002776", color: "white", padding: "12px", fontWeight: 600, borderRadius: "4px", border: "none", fontSize: "13px", opacity: pending ? 0.7 : 1 }}
                >
                  {pending ? "..." : "Pix"}
                </button>
              </>
            )}
          </div>
          {metodoEscolhido !== "cartao" && ciclo2 !== "mensal" && (
            <div style={{ background: "#FFF9E6", border: "2px solid #FFDF00", borderRadius: "6px", padding: "12px", marginTop: "12px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#8A6116", marginBottom: "8px" }}>
                💳 Ou parcele no cartão
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "10px" }}>
                <label htmlFor={`parcelas-${slug}`} style={{ fontSize: "13px", fontWeight: 600, color: "#262626" }}>
                  Em quantas parcelas?
                </label>
                <select
                  id={`parcelas-${slug}`}
                  name="parcelas"
                  value={parcelasSelecionadas}
                  onChange={(e) => setParcelasEscolhidas(Number(e.target.value))}
                  style={{ flex: 1, padding: "8px 10px", border: "1px solid #CCC", borderRadius: "4px", fontSize: "13px", fontWeight: 600 }}
                >
                  {parcelasOpcoes.map((n) => (
                    <option key={n} value={n}>
                      {n}x de {brl(Math.round(totalCiclo / n))}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                name="metodoPagamento"
                value="parcelado"
                disabled={pending}
                style={{ width: "100%", background: "#002776", border: "none", color: "white", padding: "12px", fontWeight: 700, borderRadius: "4px", fontSize: "14px", opacity: pending ? 0.7 : 1 }}
              >
                {pending ? "..." : `Parcelar no cartão — ${parcelasSelecionadas}x de ${brl(valorParcelaCentavos)}`}
              </button>
            </div>
          )}
          </>
          )}
        </form>
      )}
    </div>
  );
}

export default function AssinaturaPlanos({
  isLoggedIn,
  planoAtual,
  cta,
  planoParceladoAte,
}: {
  isLoggedIn: boolean;
  planoAtual: string;
  cta: string;
  planoParceladoAte?: Date | null;
}) {
  const [aba, setAba] = useState<AbaPlanos>("autores");
  const ciclo: CicloAssinatura = "mensal";

  return (
    <>
      <AssinaturaPremiumPopup planoAtual={planoAtual} isLoggedIn={isLoggedIn} />
      <div style={{ display: "flex", justifyContent: "center", gap: "8px", marginBottom: "32px" }}>
        {ABAS.map((c) => (
          <button
            key={c.id}
            onClick={() => setAba(c.id)}
            className="pulse-btn"
            style={{
              background: aba === c.id ? "#FFDF00" : "rgba(255,255,255,0.1)",
              color: aba === c.id ? "#002776" : "white",
              border: "none",
              padding: "10px 18px",
              borderRadius: "20px",
              fontSize: "13px",
              fontWeight: 700,
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      {aba === "editoras" && (
        <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "20px", maxWidth: "900px", margin: "0 auto", alignItems: "stretch" }}>
          <PlanoPagoCard
            slug="editoraParceira"
            ciclo={ciclo}
            isLoggedIn={isLoggedIn}
            planoAtual={planoAtual}
            planoParceladoAte={planoParceladoAte ?? null}
            recursos={[
              "Cadastro de até 10 autores da editora, cada um com página própria (foto e minibiografia)",
              "Galeria de até 10 fotos e agenda de até 3 eventos por autor",
              "Participação em 1 bienal: 2 espaços de 2 horas",
              "Pagamento único de 12 meses",
            ]}
          />
          <PlanoPagoCard
            slug="editoraPremium"
            ciclo={ciclo}
            destaqueLabel="★ MAIS COMPLETO"
            isLoggedIn={isLoggedIn}
            planoAtual={planoAtual}
            planoParceladoAte={planoParceladoAte ?? null}
            recursos={[
              "Tudo da Editora Parceira",
              "Cadastro de até 25 autores da editora, cada um com página própria, livros, galeria e agenda",
              "Até 120 livros cadastrados",
              "Participação em 1 bienal: até 4 espaços de 2 horas",
            ]}
          />
        </div>
      )}
      <div className="responsive-grid" style={{ display: aba === "autores" ? "grid" : "none", gridTemplateColumns: "repeat(4, 1fr)", gap: "20px", maxWidth: "1360px", margin: "0 auto", alignItems: "start" }}>
        <div style={{ background: "white", color: "#262626", borderRadius: "8px", padding: "32px", display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: "18px", marginBottom: "8px" }}>Iniciante</div>
            <div style={{ fontSize: "36px", fontWeight: 700, color: "#002776" }}>
              R$ 0<span style={{ fontSize: "14px", fontWeight: 500, color: "#666" }}>/mês</span>
            </div>
            <p style={{ fontSize: "13px", color: "#666", marginTop: "8px" }}>Comece sua jornada, construa sua presença e apresente sua trajetória ao mundo.</p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "14px", flex: 1 }}>
            <div style={{ display: "flex", gap: "8px" }}>✅ Perfil público limitado</div>
            <div style={{ display: "flex", gap: "8px" }}>✅ Foto e minibio (até 300 caracteres)</div>
            <div style={{ display: "flex", gap: "8px" }}>✅ Redes sociais</div>
            <div style={{ display: "flex", gap: "8px" }}>✅ Portfólio cultural em PDF limitado</div>
            <div style={{ display: "flex", gap: "8px" }}>✅ Avaliações de leitores</div>
          </div>
          {isLoggedIn && planoAtual === "Iniciante" ? (
            <div style={{ textAlign: "center", background: "#E3F4E9", color: "#009B3A", padding: "12px", fontWeight: 600, borderRadius: "4px", fontSize: "14px" }}>
              ✓ Seu plano atual
            </div>
          ) : (
            <Link href={cta} style={{ display: "block", textAlign: "center", background: "white", border: "2px solid #002776", color: "#002776", padding: "12px", fontWeight: 600, borderRadius: "4px", textDecoration: "none" }}>
              Começar grátis
            </Link>
          )}
        </div>

        <PlanoPagoCard
          slug="essencial"
          ciclo={ciclo}
          isLoggedIn={isLoggedIn}
          planoAtual={planoAtual}
          planoParceladoAte={planoParceladoAte ?? null}
          recursos={[
            "Perfil público completo",
            "Portfólio cultural em PDF completo",
            "Venda de livros (comissão de 25%)",
            "Galeria de fotos",
            "Agenda de eventos",
            "Loja própria",
            "Relatório de vendas básico",
          ]}
        />

        <PlanoPagoCard
          slug="premiumNacional"
          ciclo={ciclo}
          isLoggedIn={isLoggedIn}
          planoAtual={planoAtual}
          planoParceladoAte={planoParceladoAte ?? null}
          recursos={[
            "Tudo do Autor Essencial",
            "Comissão reduzida (10%)",
            "Destaque nas páginas de Autores e Livros",
            "Destaque na página inicial",
            "Selo de perfil verificado",
            "Participação em até 2 bienais: 2h em cada uma, ou 4h em uma só",
            "Relatório de vendas detalhado",
            "Prioridade no suporte",
          ]}
        />

        <PlanoPagoCard
          slug="premiumPlusNacional"
          ciclo={ciclo}
          destaqueLabel="★ MAIS COMPLETO"
          elevado
          isLoggedIn={isLoggedIn}
          planoAtual={planoAtual}
          planoParceladoAte={planoParceladoAte ?? null}
          recursos={[
            "Tudo do Autor Premium Nacional",
            "Card exclusivo no Instagram do coletivo",
            "16 horas de participação em até 4 bienais, em blocos de 4h por bienal",
            "Seus livros expostos todos os dias da bienal (até 40 capas)",
            "Taxa de 20% sobre o valor de capa, que fica com o coletivo (máquina de cartão, logística etc.)",
            "Acesso ao Grupo Premium exclusivo",
            "Acesso a editais e chamadas exclusivas",
          ]}
        />
      </div>
    </>
  );
}

"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  validateStep1,
  createAccount,
  type Step1Data,
  type PlanId,
  type Cycle,
  type DadosCartao,
} from "@/app/cadastro/actions";
import GoogleIcon from "./GoogleIcon";
import TurnstileWidget from "./TurnstileWidget";
import PasswordInput from "./PasswordInput";
import PasswordStrengthChecklist from "./PasswordStrengthChecklist";
import { GENEROS } from "@/lib/genres";
import { PLANOS_PAGOS, type PlanoPagoSlug, valorCicloCentavos, CICLO_MESES, parcelasDisponiveisPlano, PARCELAS_MAX_PLANO_UNICO, ehPlanoPagamentoUnico, DESCONTO_PLANO_UNICO_ATE_PARCELAS, valorPlanoUnicoCentavos, descontoPlanoPercentual, valorPlanoPorMetodoCentavos, PREMIUM_PLUS_OFERTA_NOME } from "@/lib/plans";
import OpcoesPagamentoPremiumPlus, { rotuloConfirmarPremiumPlus } from "./OpcoesPagamentoPremiumPlus";
import OpcoesPagamentoNacional, { rotuloConfirmarNacional } from "./OpcoesPagamentoNacional";
import { validarCpf } from "@/lib/cpf";
import { buscarEnderecoPorCep } from "@/lib/cep";

const PLANS: { id: PlanId; nome: string; desc: string; badge: string; disponivel: boolean }[] = [
  { id: "free", nome: "Iniciante", desc: "Para começar sua jornada no coletivo", badge: "", disponivel: true },
  { id: "essencial", nome: "Autor Essencial", desc: "Tudo que você precisa para vender e divulgar", badge: "", disponivel: true },
  { id: "premiumNacional", nome: "Autor Premium Nacional", desc: "Máxima visibilidade e participação em até 2 bienais", badge: "", disponivel: true },
  { id: "premiumPlusNacional", nome: "Autor Premium+ Nacional", desc: "Visibilidade total e 16h de participação em até 4 bienais", badge: "★ MAIS COMPLETO", disponivel: true },
  { id: "editoraParceira", nome: "Editora Parceira", desc: "Para editoras: cadastre até 10 autores, cada um com página própria", badge: "", disponivel: true },
  { id: "editoraPremium", nome: "Editora Premium", desc: "Para editoras: até 25 autores, 120 livros e 1 bienal com até 4 espaços de 2h", badge: "", disponivel: true },
];

const CICLOS: { id: Cycle; label: string }[] = [
  { id: "mensal", label: "Mensal" },
  { id: "semestral", label: "Semestral (-10%)" },
  { id: "anual", label: "Anual (menor preço)" },
];

import { brlMilhar as brl } from "@/lib/format";

function priceFor(id: PlanId, cycle: Cycle) {
  if (id === "free") return { preco: brl(0), suffix: "/mês", precoCheio: undefined, oferta: 0 };
  // Premium+ só existe no ciclo anual — ignora o ciclo passado (o seletor nem aparece
  // quando esse plano está selecionado) e sempre mostra o preço anual fixo.
  const cicloEfetivo = id === "premiumPlus" || ehPlanoPagamentoUnico(id) ? "anual" : cycle;
  const totalCheio = valorCicloCentavos(PLANOS_PAGOS[id], cicloEfetivo);
  const suffix = ehPlanoPagamentoUnico(id) ? "por 12 meses" : cicloEfetivo === "anual" ? "/ano" : cicloEfetivo === "semestral" ? "/semestre" : "/mês";
  // Oferta do Premium+: Pix e cartão à vista com desconto (o parcelado continua no valor cheio).
  const oferta = id === "premiumPlus" ? descontoPlanoPercentual("premiumPlus", "anual", "pix") : 0;
  if (oferta > 0) {
    return { preco: brl(valorPlanoPorMetodoCentavos("premiumPlus", "anual", "pix")), suffix, precoCheio: brl(totalCheio), oferta };
  }
  return { preco: brl(totalCheio), suffix, precoCheio: undefined, oferta: 0 };
}

function cycleLabel(cycle: Cycle) {
  return cycle === "semestral" ? "Semestral" : cycle === "anual" ? "Anual" : "Mensal";
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px",
  border: "1px solid #DDD",
  borderRadius: "6px",
  fontSize: "14px",
};
const labelStyle: React.CSSProperties = { display: "block", fontSize: "14px", fontWeight: 600, marginBottom: "8px" };

export default function CadastroWizard() {
  // Quem já escolheu plano e ciclo na página de Planos e Assinaturas chega aqui com
  // ?plano=essencial|premium&ciclo=mensal|semestral|anual — sem isso, a pessoa via os
  // botões de ciclo resetados pro padrão e podia nem notar que precisava escolher de novo.
  const searchParams = useSearchParams();
  const planoParam = searchParams.get("plano");
  const cicloParam = searchParams.get("ciclo");
  const planoInicial: PlanId =
    planoParam === "essencial" || planoParam === "premiumNacional" || planoParam === "premiumPlusNacional" || planoParam === "editoraParceira" || planoParam === "editoraPremium"
      ? planoParam
      : planoParam === "premium"
        ? "premiumNacional" // o Premium antigo não é mais vendido: quem chega por link antigo vai para o Nacional
        : planoParam === "premiumPlus"
          ? "premiumPlusNacional" // idem para o Premium+ antigo
          : "free";
  const cicloInicial: Cycle = cicloParam === "semestral" || cicloParam === "anual" ? cicloParam : "mensal";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [cycle, setCycle] = useState<Cycle>(cicloInicial);
  const [plan, setPlan] = useState<PlanId>(planoInicial);
  const [cpf, setCpf] = useState("");
  const [metodoEscolhido, setMetodoEscolhido] = useState<"cartao" | "pix" | "parcelado" | null>(null);
  const [parcelasEscolhidas, setParcelasEscolhidas] = useState<number | null>(null);
  const [telefone, setTelefone] = useState("");
  const [cep, setCep] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [enderecoResumo, setEnderecoResumo] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [pixQrCode, setPixQrCode] = useState<{ payload: string; image: string } | null>(null);
  const [step1Data, setStep1Data] = useState<Step1Data | null>(null);
  const [step1Error, setStep1Error] = useState("");
  const [finishError, setFinishError] = useState("");
  const [senha, setSenha] = useState("");
  const [pending, startTransition] = useTransition();

  function submitStep1(formData: FormData) {
    setStep1Error("");
    startTransition(async () => {
      const result = await validateStep1(formData);
      if ("error" in result) {
        setStep1Error(result.error);
        return;
      }
      setStep1Data(result.data);
      setStep(2);
      window.scrollTo(0, 0);
    });
  }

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

  // Premium+ só existe no ciclo anual — o seletor de ciclo nem aparece quando esse plano
  // está selecionado, então usa sempre "anual" pra ele, independente do que `cycle` (que
  // guarda a última escolha feita pra Essencial/Premium) esteja no momento.
  const planoUnico = plan !== "free" && ehPlanoPagamentoUnico(plan);
  // Premium+ e Premium Nacional escolhem a forma de pagamento na própria tela (sem renovação automática no Nacional).
  const escolhaNaTela = planoUnico;
  const cicloEfetivo: Cycle = escolhaNaTela ? "anual" : cycle;

  function finish(metodoPagamento: "cartao" | "pix" | "parcelado", dadosCartao?: DadosCartao, installmentCountEscolhido?: number) {
    if (!step1Data) return;
    if (plan !== "free" && !validarCpf(cpf)) {
      setFinishError("CPF inválido.");
      return;
    }
    setFinishError("");
    startTransition(async () => {
      try {
        const result = await createAccount(step1Data, plan, cicloEfetivo, cpf, metodoPagamento, dadosCartao, installmentCountEscolhido);
        if (result && "error" in result) {
          setFinishError(result.error);
          return;
        }
        if (result?.pixQrCode) {
          setPixQrCode(result.pixQrCode);
        }
      } catch (e) {
        // redirect() lança um erro especial (digest "NEXT_REDIRECT") pra navegar —
        // não é um erro de verdade, só deixa o redirecionamento seguir normalmente.
        if (typeof e === "object" && e !== null && "digest" in e && typeof e.digest === "string" && e.digest.startsWith("NEXT_REDIRECT")) {
          return;
        }
        setFinishError(e instanceof Error ? e.message : "Não foi possível concluir o cadastro.");
      }
    });
  }

  const circle = (active: boolean, done: boolean): React.CSSProperties => ({
    width: "38px",
    height: "38px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 700,
    fontSize: "15px",
    background: active ? "#009B3A" : done ? "#002776" : "#E5E7EB",
    color: active || done ? "white" : "#999",
  });
  const label = (active: boolean): React.CSSProperties => ({
    fontSize: "12px",
    fontWeight: active ? 700 : 500,
    color: active ? "#002776" : "#999",
  });
  const bar = (done: boolean): React.CSSProperties => ({
    flex: 1,
    height: "2px",
    background: done ? "#002776" : "#E5E7EB",
    margin: "0 8px",
    marginBottom: "22px",
  });

  const selPlan = PLANS.find((p) => p.id === plan)!;
  const selPrice = priceFor(selPlan.id, cicloEfetivo);
  // Parcelamento não vale pro ciclo mensal (só semestral/anual) — a pessoa escolhe entre
  // 1x e o número de meses do ciclo (6 no semestral, 12 no anual); se a escolha guardada
  // não existir mais nas opções do ciclo atual (ex.: trocou de anual pra semestral depois
  // de escolher 10x), o Math.min cai pro máximo válido em vez de sumir a seleção.
  const installmentCountMax = planoUnico ? (PARCELAS_MAX_PLANO_UNICO[plan as PlanoPagoSlug] ?? 12) : CICLO_MESES[cicloEfetivo];
  const parcelasOpcoes = plan !== "free" ? parcelasDisponiveisPlano(plan, cicloEfetivo) : [];
  // Plano de pagamento único: começa em 6x, o máximo com desconto.
  const installmentCount = Math.min(parcelasEscolhidas ?? (planoUnico ? DESCONTO_PLANO_UNICO_ATE_PARCELAS : installmentCountMax), installmentCountMax);
  const installmentValueCentavos =
    plan !== "free" && planoUnico
      ? Math.round(valorPlanoUnicoCentavos(plan, "parcelado", installmentCount) / installmentCount)
      : plan !== "free" && cicloEfetivo !== "mensal"
        ? Math.round(valorCicloCentavos(PLANOS_PAGOS[plan], cicloEfetivo) / installmentCount)
        : 0;

  function goToStep(n: 1 | 2) {
    if (n < step) {
      // Ao sair da tela de pagamento, esquece o "cartão à vista" já escolhido: senão, ao voltar
      // pra ela, os botões de Pix e parcelado não aparecem e não dá pra trocar de ideia.
      setMetodoEscolhido(null);
      setFinishError("");
      setStep(n);
    }
  }

  // "Voltar" na tela de pagamento: com o cartão à vista aberto, primeiro volta pra escolha da
  // forma de pagamento (Pix, cartão ou parcelado); só de lá volta pro plano.
  function voltarDoPagamento() {
    setFinishError("");
    // No Premium+ a forma de pagamento é uma escolha na própria tela: "Voltar" sempre volta pro plano.
    if (metodoEscolhido && !escolhaNaTela) {
      setMetodoEscolhido(null);
    } else {
      setStep(2);
    }
  }

  return (
    <div className="section-pad-md" style={{ flex: 1, background: "white", color: "#262626", padding: "40px 48px", borderRadius: "12px", maxWidth: "720px", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: "32px" }}>
        <div
          onClick={() => goToStep(1)}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", flexShrink: 0, cursor: step > 1 ? "pointer" : "default" }}
        >
          <div style={circle(step === 1, step > 1)}>1</div>
          <div style={label(step === 1)}>Dados</div>
        </div>
        <div style={bar(step > 1)} />
        <div
          onClick={() => goToStep(2)}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", flexShrink: 0, cursor: step > 2 ? "pointer" : "default" }}
        >
          <div style={circle(step === 2, step > 2)}>2</div>
          <div style={label(step === 2)}>Plano</div>
        </div>
        <div style={bar(step > 2)} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          <div style={circle(step === 3, false)}>3</div>
          <div style={label(step === 3)}>Pagamento</div>
        </div>
      </div>

      {step === 1 && (
        <div>
          <h2 style={{ fontSize: "26px", fontWeight: 700, marginBottom: "6px" }}>Seus dados</h2>
          <p style={{ fontSize: "14px", color: "#666", marginBottom: "28px" }}>
            Preencha suas informações para criar a conta de autor(a).
          </p>
          <form action={submitStep1} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label style={labelStyle}>Nome completo</label>
              <input name="nome" type="text" required placeholder="Digite seu nome completo" style={inputStyle} defaultValue={step1Data?.nome} />
            </div>
            <div>
              <label style={labelStyle}>E-mail</label>
              <input name="email" type="email" required placeholder="seunome@email.com" style={inputStyle} defaultValue={step1Data?.email} />
            </div>
            <div>
              <label style={labelStyle}>Gêneros literários (selecione um ou mais)</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", padding: "12px", border: "1px solid #DDD", borderRadius: "6px" }}>
                {GENEROS.map((g) => (
                  <label key={g} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: 400 }}>
                    <input
                      type="checkbox"
                      name="generos"
                      value={g}
                      defaultChecked={step1Data?.generos ? step1Data.generos.includes(g) : g === "Romance"}
                    />
                    {g}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle}>Cidade / UF</label>
              <input name="cidade" type="text" required placeholder="Ex: São Paulo, SP" style={inputStyle} defaultValue={step1Data?.cidade} />
            </div>
            <div>
              <label style={labelStyle}>Bio breve (opcional)</label>
              <textarea name="bio" placeholder="Fale um pouco sobre você e sua escrita..." style={{ ...inputStyle, minHeight: "70px", resize: "vertical" }} defaultValue={step1Data?.bio} />
            </div>
            <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <div>
                <label style={labelStyle}>Senha</label>
                <PasswordInput name="senha" required minLength={8} autoComplete="new-password" placeholder="Crie uma senha" style={inputStyle} onChange={setSenha} />
              </div>
              <div>
                <label style={labelStyle}>Confirmar senha</label>
                <PasswordInput name="confirmar" required minLength={8} autoComplete="new-password" placeholder="Repita a senha" style={inputStyle} />
              </div>
            </div>
            <PasswordStrengthChecklist senha={senha} />
            <label style={{ display: "flex", gap: "8px", fontSize: "13px", alignItems: "flex-start", marginTop: "4px" }}>
              <input type="checkbox" required style={{ marginTop: "3px" }} />
              <span>
                Li e concordo com os{" "}
                <Link href="/termos-de-uso" target="_blank" rel="noopener noreferrer" style={{ color: "#002776", fontWeight: 600 }}>
                  Termos de Uso
                </Link>{" "}
                e a{" "}
                <Link href="/politica-de-privacidade" target="_blank" rel="noopener noreferrer" style={{ color: "#002776", fontWeight: 600 }}>
                  Política de Privacidade
                </Link>
              </span>
            </label>
            <TurnstileWidget />
            {step1Error && (
              <div style={{ color: "#C0392B", fontSize: "13px", background: "#FDEDEC", padding: "10px 14px", borderRadius: "6px" }}>
                {step1Error}
              </div>
            )}
            <button type="submit" disabled={pending} style={{ background: "#009B3A", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", marginTop: "8px", opacity: pending ? 0.7 : 1 }}>
              {pending ? "Validando..." : "Continuar →"}
            </button>
          </form>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", margin: "24px 0", fontSize: "13px", color: "#999" }}>
            <div style={{ flex: 1, height: "1px", background: "#DDD" }} />
            ou cadastre-se com
            <div style={{ flex: 1, height: "1px", background: "#DDD" }} />
          </div>
          <a
            href="/api/auth/google"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", background: "white", border: "1px solid #DDD", padding: "12px", fontWeight: 600, borderRadius: "6px", fontSize: "13px", color: "#262626", textDecoration: "none" }}
          >
            <GoogleIcon size={16} /> Continuar com Google
          </a>
          <p style={{ textAlign: "center", marginTop: "20px", fontSize: "14px" }}>
            Já tem uma conta? <a href="/login" style={{ color: "#009B3A", fontWeight: 600 }}>Entrar</a>
          </p>
        </div>
      )}

      {step === 2 && (
        <div>
          <h2 style={{ fontSize: "26px", fontWeight: 700, marginBottom: "6px" }}>Escolha seu plano</h2>
          <p style={{ fontSize: "14px", color: "#666", marginBottom: "20px" }}>
            Comece grátis no Iniciante ou já escolha um plano pago — você pode trocar quando quiser depois.
          </p>
          {plan === "premiumPlus" && (
            <p style={{ fontSize: "12px", color: "#666", background: "#F6F6F6", padding: "10px 14px", borderRadius: "6px", marginBottom: "20px" }}>
              O Premium+ é cobrado só no ciclo anual (R$ 900,00/ano
              {descontoPlanoPercentual("premiumPlus", "anual", "pix") > 0
                ? `; oferta ${PREMIUM_PLUS_OFERTA_NOME}: ${descontoPlanoPercentual("premiumPlus", "anual", "pix")}% de desconto no Pix ou cartão à vista, ${brl(valorPlanoPorMetodoCentavos("premiumPlus", "anual", "pix"))}`
                : ""}
              ).
            </p>
          )}
          {planoUnico && (
            <p style={{ fontSize: "12px", color: "#666", background: "#F6F6F6", padding: "10px 14px", borderRadius: "6px", marginBottom: "20px" }}>
              {plan.startsWith("editora") ? "A" : "O"} {PLANOS_PAGOS[plan as PlanoPagoSlug].nome.replace("Autor ", "")} é um pagamento único de {brl(PLANOS_PAGOS[plan as PlanoPagoSlug].valorUnicoCentavos ?? 0)}, válido por 12 meses (Pix à vista ou cartão em até 12x), sem renovação automática. 10% de desconto no Pix e no cartão em até 6x.
            </p>
          )}
          {!escolhaNaTela && (
            <div style={{ display: "flex", gap: "8px", marginBottom: "20px" }}>
              {CICLOS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCycle(c.id)}
                  className="pulse-btn"
                  style={{
                    background: cycle === c.id ? "#009B3A" : "white",
                    color: cycle === c.id ? "white" : "#262626",
                    border: cycle === c.id ? "none" : "1px solid #DDD",
                    padding: "8px 16px",
                    borderRadius: "20px",
                    fontSize: "13px",
                    fontWeight: 700,
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {PLANS.map((p) => {
              const pr = priceFor(p.id, cycle);
              const sel = plan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!p.disponivel}
                  onClick={() => p.disponivel && setPlan(p.id)}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "16px",
                    width: "100%",
                    background: sel ? "#F1F8F4" : "white",
                    border: sel ? "2px solid #009B3A" : "1px solid #DDD",
                    borderRadius: "8px",
                    padding: "18px 20px",
                    textAlign: "left",
                    opacity: p.disponivel ? 1 : 0.55,
                    cursor: p.disponivel ? "pointer" : "not-allowed",
                  }}
                >
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontWeight: 700, fontSize: "16px", display: "flex", alignItems: "center", gap: "10px" }}>
                      {p.nome}
                      {p.badge && (
                        <span style={{ background: p.disponivel ? "#FFDF00" : "#DDD", color: p.disponivel ? "#002776" : "#666", fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "10px" }}>
                          {p.badge}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", color: "#666", marginTop: "4px" }}>{p.desc}</div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    {pr.precoCheio && <div style={{ fontSize: "12px", color: "#999", textDecoration: "line-through" }}>{pr.precoCheio}</div>}
                    <div style={{ fontSize: "22px", fontWeight: 700, color: "#002776" }}>{pr.preco}</div>
                    <div style={{ fontSize: "12px", color: "#666" }}>{pr.suffix}</div>
                    {pr.oferta > 0 && (
                      <div style={{ display: "inline-block", marginTop: "4px", background: "#111", color: "#FFDF00", fontSize: "10px", fontWeight: 700, padding: "2px 7px", borderRadius: "10px" }}>
                        🖤 {PREMIUM_PLUS_OFERTA_NOME}: {pr.oferta}% OFF no Pix ou cartão à vista
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: "12px", marginTop: "28px" }}>
            <button onClick={() => setStep(1)} style={{ flex: "0 0 auto", background: "white", border: "1px solid #CCC", color: "#262626", padding: "14px 24px", fontWeight: 600, borderRadius: "6px", fontSize: "15px" }}>
              ← Voltar
            </button>
            <button onClick={() => setStep(3)} style={{ flex: 1, background: "#009B3A", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px" }}>
              Continuar →
            </button>
          </div>
        </div>
      )}

      {step === 3 && pixQrCode && (
        <div>
          <h2 style={{ fontSize: "26px", fontWeight: 700, marginBottom: "6px" }}>Autorize o Pix Automático</h2>
          <p style={{ fontSize: "14px", color: "#666", marginBottom: "24px" }}>
            Falta só um passo: escaneie o QR Code com o app do seu banco pra autorizar a cobrança automática do plano {selPlan.nome}.
          </p>
          <div style={{ textAlign: "center", background: "#F6F6F6", borderRadius: "8px", padding: "24px", marginBottom: "20px" }}>
            {pixQrCode.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:image/png;base64,${pixQrCode.image}`} alt="QR Code Pix Automático" style={{ width: "200px", height: "200px", margin: "0 auto 14px" }} />
            )}
            <textarea
              readOnly
              value={pixQrCode.payload}
              onClick={(e) => e.currentTarget.select()}
              rows={3}
              style={{ width: "100%", fontSize: "11px", padding: "8px", border: "1px solid #DDD", borderRadius: "4px", resize: "none" }}
            />
            <p style={{ fontSize: "12px", color: "#666", marginTop: "14px" }}>
              Sua conta só é criada depois que você autorizar — assim que confirmar no app do banco, você recebe um e-mail de boas-vindas e já pode entrar com o e-mail e a senha que você acabou de criar.
            </p>
          </div>
          <Link href="/login" style={{ display: "block", textAlign: "center", background: "#009B3A", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", textDecoration: "none" }}>
            Já autorizei, ir para o login
          </Link>
        </div>
      )}

      {step === 3 && !pixQrCode && (
        <div>
          <h2 style={{ fontSize: "26px", fontWeight: 700, marginBottom: "6px" }}>Pagamento</h2>
          <p style={{ fontSize: "14px", color: "#666", marginBottom: "24px" }}>
            Revise seu plano e informe os dados de pagamento.
          </p>
          <div style={{ background: "#F6F6F6", borderRadius: "8px", padding: "18px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
            <div>
              <div style={{ fontSize: "12px", color: "#666" }}>Plano selecionado</div>
              <div style={{ fontWeight: 700, fontSize: "16px" }}>
                {selPlan.nome} · {planoUnico ? "pagamento único" : cycleLabel(cicloEfetivo)}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              {planoUnico && metodoEscolhido ? (
                <>
                  <div style={{ fontSize: "24px", fontWeight: 700, color: "#002776" }}>
                    {brl(planoUnico ? valorPlanoUnicoCentavos(plan, metodoEscolhido, installmentCount) : valorPlanoPorMetodoCentavos(plan, "anual", metodoEscolhido))}
                  </div>
                  <div style={{ fontSize: "12px", color: "#666" }}>
                    {metodoEscolhido === "parcelado" ? `${planoUnico ? "por 12 meses" : "/ano"} · ${installmentCount}x de ${brl(installmentValueCentavos)}` : planoUnico ? "por 12 meses" : "/ano"}
                  </div>
                </>
              ) : (
                <>
                  {selPrice.precoCheio && <div style={{ fontSize: "12px", color: "#999", textDecoration: "line-through" }}>{selPrice.precoCheio}</div>}
                  <div style={{ fontSize: "24px", fontWeight: 700, color: "#002776" }}>{selPrice.preco}</div>
                  <div style={{ fontSize: "12px", color: "#666" }}>{selPrice.suffix}</div>
                  {selPrice.oferta > 0 && <div style={{ fontSize: "11px", color: "#111", fontWeight: 700 }}>🖤 {PREMIUM_PLUS_OFERTA_NOME}: {selPrice.oferta}% OFF no Pix ou cartão à vista</div>}
                </>
              )}
            </div>
          </div>

          <div style={{ background: "#E9F5EE", border: "1px solid #BFE3CE", borderRadius: "8px", padding: "20px", textAlign: "center", fontSize: "14px", marginBottom: "24px" }}>
            {plan === "free" ? (
              <>🎉 O plano <strong>Iniciante</strong> não tem cobrança. Você pode fazer upgrade quando quiser depois.</>
            ) : (
              <>🔒 Escolha como pagar: no cartão, você é redirecionado(a) para uma página segura da Asaas; no Pix, autoriza direto pelo app do seu banco. Sua conta só é criada de fato depois que o pagamento for confirmado.</>
            )}
          </div>

          {planoUnico && (
            <OpcoesPagamentoNacional slug={plan as PlanoPagoSlug} metodo={metodoEscolhido} onEscolher={setMetodoEscolhido} parcelas={installmentCount} onParcelas={setParcelasEscolhidas} desabilitado={pending} />
          )}
          {plan === "premiumPlus" && (
            <OpcoesPagamentoPremiumPlus metodo={metodoEscolhido} onEscolher={setMetodoEscolhido} parcelas={installmentCount} onParcelas={setParcelasEscolhidas} desabilitado={pending} />
          )}

          {plan !== "free" && (
            <div style={{ marginBottom: "24px" }}>
              <label style={labelStyle}>CPF</label>
              <input
                type="text"
                required
                placeholder="Seu CPF"
                style={inputStyle}
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
              />
            </div>
          )}

          {plan !== "free" && metodoEscolhido === "cartao" && (
            <div style={{ marginBottom: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={labelStyle}>Telefone</label>
                <input type="tel" required placeholder="(11) 91234-5678" style={inputStyle} value={telefone} onChange={(e) => setTelefone(e.target.value)} />
              </div>
              <div className="responsive-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div>
                  <label style={labelStyle}>CEP</label>
                  <input type="text" required placeholder="00000-000" style={inputStyle} value={cep} onChange={(e) => setCep(e.target.value)} onBlur={onCepBlur} />
                </div>
                <div>
                  <label style={labelStyle}>Número</label>
                  <input type="text" required placeholder="Nº" style={inputStyle} value={numero} onChange={(e) => setNumero(e.target.value)} />
                </div>
              </div>
              {buscandoCep && <p style={{ fontSize: "12px", color: "#999" }}>Buscando endereço...</p>}
              {enderecoResumo && <p style={{ fontSize: "12px", color: "#666" }}>{enderecoResumo}</p>}
              <div>
                <label style={labelStyle}>Complemento (opcional)</label>
                <input type="text" placeholder="Apto, bloco..." style={inputStyle} value={complemento} onChange={(e) => setComplemento(e.target.value)} />
              </div>
            </div>
          )}

          {finishError && (
            <div style={{ color: "#C0392B", fontSize: "13px", background: "#FDEDEC", padding: "10px 14px", borderRadius: "6px", marginBottom: "16px" }}>
              {finishError}
            </div>
          )}
          {plan !== "free" && !escolhaNaTela && (
            <p style={{ fontSize: "12px", color: "#999", marginBottom: "8px" }}>
              Cartão e Pix renovam automaticamente a cada ciclo, cobrando o valor cheio.
            </p>
          )}
          <div style={{ display: "flex", gap: "12px" }}>
            <button onClick={voltarDoPagamento} style={{ flex: "0 0 auto", background: "white", border: "1px solid #CCC", color: "#262626", padding: "14px 24px", fontWeight: 600, borderRadius: "6px", fontSize: "15px" }}>
              {metodoEscolhido && !escolhaNaTela ? "← Trocar forma de pagamento" : "← Voltar"}
            </button>
            {plan === "free" ? (
              <button onClick={() => finish("cartao")} disabled={pending} style={{ flex: 1, background: "#009B3A", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", opacity: pending ? 0.7 : 1 }}>
                {pending ? "Finalizando..." : "Concluir cadastro"}
              </button>
            ) : escolhaNaTela ? (
              <button
                onClick={() => finish(metodoEscolhido!, metodoEscolhido === "cartao" ? { telefone, cep, numero, complemento } : undefined, metodoEscolhido === "parcelado" ? installmentCount : undefined)}
                disabled={pending || !metodoEscolhido}
                style={{ flex: 1, background: metodoEscolhido ? "#009B3A" : "#BBB", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", opacity: pending ? 0.7 : 1 }}
              >
                {pending ? "Aguarde..." : planoUnico ? rotuloConfirmarNacional(plan as PlanoPagoSlug, metodoEscolhido, installmentCount) : rotuloConfirmarPremiumPlus(metodoEscolhido, installmentCount)}
              </button>
            ) : metodoEscolhido === "cartao" ? (
              <button
                onClick={() => finish("cartao", { telefone, cep, numero, complemento })}
                disabled={pending}
                style={{ flex: 1, background: "#002776", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", opacity: pending ? 0.7 : 1 }}
              >
                {pending ? "Aguarde..." : "Confirmar e ir para pagamento"}
              </button>
            ) : (
              <>
                <button onClick={() => setMetodoEscolhido("cartao")} disabled={pending} style={{ flex: 1, background: "#002776", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", opacity: pending ? 0.7 : 1 }}>
                  Cartão à vista
                </button>
                <button onClick={() => finish("pix")} disabled={pending} style={{ flex: 1, background: "#009B3A", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", opacity: pending ? 0.7 : 1 }}>
                  {pending ? "Aguarde..." : "Pagar com Pix"}
                </button>
              </>
            )}
          </div>

          {plan !== "free" && !escolhaNaTela && metodoEscolhido !== "cartao" && cicloEfetivo !== "mensal" && (
            <div style={{ background: "#FFF9E6", border: "2px solid #FFDF00", borderRadius: "6px", padding: "16px", marginTop: "16px" }}>
              <div style={{ fontSize: "14px", fontWeight: 700, color: "#8A6116", marginBottom: "10px" }}>
                💳 Ou parcele no cartão
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
                <label style={{ fontSize: "13px", fontWeight: 600, color: "#262626" }}>Em quantas parcelas?</label>
                <select
                  value={installmentCount}
                  onChange={(e) => setParcelasEscolhidas(Number(e.target.value))}
                  style={{ flex: 1, padding: "8px 10px", border: "1px solid #CCC", borderRadius: "4px", fontSize: "13px", fontWeight: 600 }}
                >
                  {parcelasOpcoes.map((n) => (
                    <option key={n} value={n}>
                      {n}x de {brl(Math.round(valorCicloCentavos(PLANOS_PAGOS[plan], cicloEfetivo) / n))}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => finish("parcelado", undefined, installmentCount)}
                disabled={pending}
                style={{ width: "100%", background: "#002776", border: "none", color: "white", padding: "14px", fontWeight: 700, borderRadius: "6px", fontSize: "15px", opacity: pending ? 0.7 : 1 }}
              >
                {pending ? "Aguarde..." : `Parcelar no cartão — ${installmentCount}x de ${brl(installmentValueCentavos)}`}
              </button>
            </div>
          )}

          <p style={{ textAlign: "center", fontSize: "12px", color: "#999", marginTop: "20px" }}>
            🔒 Pagamento seguro · Sem taxa de adesão
          </p>
        </div>
      )}
    </div>
  );
}

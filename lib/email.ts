import "server-only";
import { Resend } from "resend";
import { brl, brlMilhar } from "@/lib/format";
import { PLANOS_PAGOS, valorPlanoUnicoCentavos } from "@/lib/plans";
import { formatarReais, type ResultadoPreco } from "@/lib/precoImpressao";
import { PREMIO_WHATSAPP_ESTORNO } from "@/lib/premio";
import { PREMIO_NACIONAL_LINK_DIAS, PREMIO_NACIONAL_WHATSAPP } from "@/lib/premioNacional";
import { URL_RASTREIO_CORREIOS, ehCodigoCorreios } from "@/lib/rastreio";

const resend = new Resend(process.env.RESEND_API_KEY);
const EMAIL_FROM = process.env.EMAIL_FROM || "Autores Independentes do Brasil <contato@autoresdobrasil.com.br>";
const EMAIL_CONTATO = process.env.EMAIL_CONTATO || "contato@autoresdobrasil.com.br";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://autoresdobrasil.com.br";

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Redefinição de senha — Autores Independentes do Brasil",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Redefinir sua senha</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Recebemos um pedido para redefinir a senha da sua conta no Autores Independentes do Brasil.
          Clique no botão abaixo para escolher uma nova senha. Este link expira em 1 hora.
        </p>
        <p style="margin-top: 32px;">
          <a href="${resetUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Redefinir minha senha
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Se você não pediu essa redefinição, pode ignorar este e-mail com segurança — sua senha continua a mesma.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

export async function sendAccountCreatedEmail(to: string, nome: string, plano: string, setupUrl: string) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Sua conta foi criada — Autores Independentes do Brasil",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Bem-vindo(a), ${nome}!</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          A equipe do Autores Independentes do Brasil criou uma conta de autor(a) pra você, no plano
          <b>${plano}</b>. Falta só um passo: defina sua senha pra acessar o painel.
        </p>
        <p style="margin-top: 32px;">
          <a href="${setupUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Definir minha senha
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Este link expira em 1 hora. Se preferir, você também pode entrar com sua conta do Google usando o
          mesmo e-mail (${to}).
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

export async function sendWelcomeEmail(to: string, nome: string) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Bem-vindo(a) ao Autores Independentes do Brasil!",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Bem-vindo(a), ${nome}!</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Seu cadastro no Autores Independentes do Brasil foi concluído com sucesso.
          Agora você faz parte de um coletivo que valoriza autores independentes e leva
          suas histórias ainda mais longe.
        </p>
        <p style="font-size: 15px; line-height: 1.6;">
          Acesse seu painel para completar seu perfil, publicar seus livros e começar a
          se conectar com leitores de todo o Brasil.
        </p>
        <p style="margin-top: 32px;">
          <a href="${SITE_URL}/painel"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Acessar meu painel
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

export type OrderConfirmationItem = { titulo: string; autorNome: string; quantidade: number; precoCentavos: number; ebook?: boolean };

export async function sendOrderConfirmationEmail(
  to: string,
  data: { itens: OrderConfirmationItem[]; freteCentavos: number; totalCentavos: number }
) {
  const temEbook = data.itens.some((i) => i.ebook);
  const temFisico = data.itens.some((i) => !i.ebook);
  const linhasItens = data.itens
    .map(
      (i) => `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #F0F0F0;">
            ${escaparHtml(i.titulo)} ${i.ebook ? `<span style="color:#999;">(e-book)</span>` : `<span style="color:#999;">×${i.quantidade}</span>`}
            <br/><span style="font-size:12px;color:#999;">${escaparHtml(i.autorNome)}</span>
          </td>
          <td style="padding:8px 0;border-bottom:1px solid #F0F0F0;text-align:right;white-space:nowrap;">${brl(i.precoCentavos * i.quantidade)}</td>
        </tr>`
    )
    .join("");

  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Pagamento confirmado — Autores Independentes do Brasil",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Pagamento confirmado!</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Recebemos o pagamento do seu pedido. Obrigado por apoiar autores independentes!
          ${temFisico ? "O(s) autor(es) foram avisados e vão providenciar o envio do(s) livro(s) físico(s) — você receberá um e-mail quando for enviado." : ""}
          ${temEbook ? "Os e-books já estão liberados: você recebe, em outro e-mail, o acesso à sua estante." : ""}
        </p>
        <table style="width:100%;border-collapse:collapse;margin-top:24px;font-size:14px;">
          ${linhasItens}
          ${
            data.freteCentavos > 0
              ? `<tr><td style="padding:8px 0;color:#666;">Frete</td><td style="padding:8px 0;text-align:right;color:#666;">${brl(data.freteCentavos)}</td></tr>`
              : ""
          }
          <tr>
            <td style="padding:12px 0 0;font-weight:bold;">Total</td>
            <td style="padding:12px 0 0;text-align:right;font-weight:bold;color:#002776;">${brl(data.totalCentavos)}</td>
          </tr>
        </table>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

export type NewSaleItem = { titulo: string; quantidade: number; precoCentavos: number; ebook?: boolean };

export async function sendNewSaleEmail(
  to: string,
  data: {
    comprador: string;
    compradorEmail: string;
    compradorTelefone: string | null;
    // null quando a venda do autor é só de e-book (nada a enviar).
    endereco: string | null;
    itens: NewSaleItem[];
    freteCentavos: number | null;
    freteServico: string | null;
  }
) {
  const linhasItens = data.itens
    .map((i) => `<li>${escaparHtml(i.titulo)}${i.ebook ? " (e-book)" : ` ×${i.quantidade}`} — ${brl(i.precoCentavos * i.quantidade)}</li>`)
    .join("");

  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Você tem uma nova venda! — Autores Independentes do Brasil",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Você tem uma nova venda! 🎉</h1>
        <p style="font-size: 15px; line-height: 1.6;"><b>${escaparHtml(data.comprador)}</b> acabou de comprar:</p>
        <ul style="font-size: 15px; line-height: 1.8; padding-left: 20px;">${linhasItens}</ul>
        ${
          data.freteCentavos
            ? `<p style="font-size:15px;">Frete: ${brl(data.freteCentavos)}${data.freteServico ? ` (${data.freteServico})` : ""}</p>`
            : ""
        }
        <p style="font-size: 15px; line-height: 1.6; margin-top:16px;">
          <b>Contato do comprador:</b><br/>
          E-mail: ${data.compradorEmail}${data.compradorTelefone ? `<br/>Telefone: ${data.compradorTelefone}` : ""}
        </p>
        ${
          data.endereco
            ? `<p style="font-size: 15px; line-height: 1.6;">
          <b>Endereço de entrega:</b><br/>
          ${escaparHtml(data.endereco)}
        </p>`
            : `<p style="font-size: 15px; line-height: 1.6;">O e-book já foi liberado ao leitor automaticamente — não há nada a enviar.</p>`
        }
        <p style="margin-top: 32px;">
          <a href="${SITE_URL}/painel"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Ver no painel
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          ${data.endereco ? "O pagamento já foi confirmado. Envie o(s) livro(s) físico(s) para o endereço acima e atualize o pedido no painel." : "O repasse do e-book é feito assim que o valor fica disponível na Asaas."}
        </p>
      </div>
    `,
  });
}

/**
 * Aviso de envio ao comprador. `codigoRastreio` (já normalizado, só letras, números e hífen) aparece em destaque, com
 * link para o rastreamento dos Correios quando o código tem o formato deles. Sem `confirmarUrl`, o e-mail só avisa do envio
 * e lembra do botão "Recebi meu pedido" do e-mail anterior (o comprador já tinha recebido o pedido de confirmação).
 */
export async function sendConfirmacaoRecebimentoEmail(
  to: string,
  data: { livro: string; autorNome: string; confirmarUrl?: string; codigoRastreio?: string }
) {
  const codigo = data.codigoRastreio;
  const caixaRastreio = codigo
    ? `<div style="background: #F2F4F8; border-left: 4px solid #009B3A; border-radius: 4px; padding: 14px 16px; margin: 20px 0;">
          <div style="font-size: 12px; color: #666; text-transform: uppercase; letter-spacing: 1px;">Código de rastreio</div>
          <div style="font-size: 22px; font-weight: bold; letter-spacing: 1.5px; color: #002776; margin: 4px 0 8px;">${codigo}</div>
          ${
            ehCodigoCorreios(codigo)
              ? `<a href="${URL_RASTREIO_CORREIOS}" style="font-size: 13px; color: #002776;">Acompanhar nos Correios (cole o código na página)</a>`
              : `<span style="font-size: 13px; color: #666;">Use este código no site da transportadora para acompanhar a entrega.</span>`
          }
        </div>`
    : "";
  const confirmacao = data.confirmarUrl
    ? `<p style="font-size: 15px; line-height: 1.6;">
          Quando o livro chegar, clique no botão abaixo pra confirmar o recebimento —
          isso libera o repasse do valor para o autor.
        </p>
        <p style="margin-top: 32px;">
          <a href="${data.confirmarUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Recebi meu pedido
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Se você não confirmar, liberamos automaticamente em até 7 dias.
        </p>`
    : `<p style="font-size: 15px; line-height: 1.6;">
          Quando o livro chegar, use o botão <b>"Recebi meu pedido"</b> do e-mail que enviamos antes para confirmar o recebimento.
        </p>`;
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: codigo ? `Seu pedido foi enviado! Código de rastreio: ${codigo}` : "Seu pedido foi enviado! Confirme o recebimento",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Seu pedido foi enviado! 📦</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          <b>${data.autorNome}</b> marcou seu pedido de <b>${data.livro}</b> como enviado.
        </p>
        ${caixaRastreio}
        ${confirmacao}
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

export async function sendNovaCobrancaAssinaturaEmail(
  to: string,
  data: { planoNome: string; valorCentavos: number; invoiceUrl: string; dueDate: string }
) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: `Nova cobrança da sua assinatura ${data.planoNome}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Nova cobrança disponível</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Chegou a hora de renovar sua assinatura <b>${data.planoNome}</b>: ${brl(data.valorCentavos)},
          com vencimento em ${data.dueDate}. Pague pelo link abaixo pra manter seu plano ativo.
        </p>
        <p style="margin-top: 32px;">
          <a href="${data.invoiceUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Pagar assinatura
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Se o pagamento não for feito até o vencimento, seu plano é rebaixado automaticamente para o Iniciante.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

// Aviso, 2 meses antes da próxima cobrança, para quem assina o Autor Premium (plano antigo, descontinuado).
export async function sendPremiumDescontinuadoEmail(to: string, data: { dataRenovacao: string; assinarUrl: string }) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "O plano Autor Premium foi descontinuado — conheça o Premium Nacional",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">O plano Autor Premium foi descontinuado</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Sua assinatura continua valendo normalmente, e a próxima cobrança está prevista para <b>${data.dataRenovacao}</b>.
        </p>
        <p style="font-size: 15px; line-height: 1.6;">
          Você pode ativar o novo <b>Autor Premium Nacional</b>, que mantém as mesmas funcionalidades do plano que você já usa
          e agora inclui o direito de <b>participar de até duas bienais</b>: 2 horas em cada uma, ou 4 horas em uma só.
          É um pagamento único de ${brlMilhar(PLANOS_PAGOS.premiumNacional.valorUnicoCentavos ?? 0)}, válido por 12 meses, em até 12x no cartão ou no Pix à vista (${brlMilhar(valorPlanoUnicoCentavos("premiumNacional", "pix", 1))} com 10% de desconto no Pix e no cartão em até 6x).
        </p>
        <p style="margin-top: 32px;">
          <a href="${data.assinarUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Conhecer o Premium Nacional
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Ao ativar o novo plano, a cobrança recorrente do Autor Premium é cancelada para você não pagar duas vezes.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

export async function sendPlanoParceladoVencendoEmail(
  to: string,
  data: { planoNome: string; dataVencimento: string; renovarUrl: string }
) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: `Seu plano ${data.planoNome} está vencendo`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Seu plano está perto de vencer</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Seu plano <b>${data.planoNome}</b> (pagamento único, sem renovação automática) vale até <b>${data.dataVencimento}</b>.
          Pra continuar com acesso ao plano e aos benefícios, inclusive a participação nas bienais, depois dessa data,
          renove escolhendo Pix à vista ou cartão.
        </p>
        <p style="margin-top: 32px;">
          <a href="${data.renovarUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Renovar meu plano
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Se não renovar até o vencimento, seu plano volta automaticamente para o Iniciante.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

const RODAPE_AVISO_PLANO = `
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>`;

// Plano concedido pela equipe (sem cobrança) perto do fim da validade: avisa uma vez, 15 dias antes.
export async function sendPlanoConcedidoVencendoEmail(to: string, data: { planoNome: string; dataVencimento: string; assinarUrl: string }) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: `Seu plano ${data.planoNome} está perto de vencer`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Seu plano está perto de vencer</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Seu plano <b>${data.planoNome}</b>, concedido pela nossa equipe, vale até <b>${data.dataVencimento}</b>.
          Depois dessa data a conta volta para o plano Iniciante e os benefícios do plano deixam de valer.
        </p>
        <p style="font-size: 15px; line-height: 1.6;">
          Para continuar com o plano, assine pelo site ou fale com a nossa equipe antes do vencimento.
        </p>
        <p style="margin-top: 32px;">
          <a href="${data.assinarUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Ver os planos
          </a>
        </p>${RODAPE_AVISO_PLANO}
      </div>
    `,
  });
}

// Plano que venceu e voltou para o Iniciante (pagamento único ou concedido pela equipe): avisa no dia em que a conta é rebaixada.
export async function sendPlanoVencidoEmail(to: string, data: { planoNome: string; assinarUrl: string; ehEditora: boolean }) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: `Seu plano ${data.planoNome} venceu`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Seu plano venceu</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          O seu plano <b>${data.planoNome}</b> chegou ao fim e a sua conta voltou para o plano <b>Iniciante</b>.
          Seus dados e seus livros continuam guardados, mas os benefícios do plano, como a participação nas bienais, deixam de valer.
        </p>
        ${data.ehEditora ? `<p style="font-size: 15px; line-height: 1.6;">Os autores cadastrados pela editora ficam fora do site até a renovação do plano, e voltam quando ele for renovado.</p>` : ""}
        <p style="font-size: 15px; line-height: 1.6;">
          Para voltar a usar os benefícios, é só renovar o plano.
        </p>
        <p style="margin-top: 32px;">
          <a href="${data.assinarUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Renovar meu plano
          </a>
        </p>${RODAPE_AVISO_PLANO}
      </div>
    `,
  });
}

export async function sendContactFormEmail(data: { nome: string; email: string; assunto: string; mensagem: string }) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    replyTo: data.email,
    subject: `[Fale conosco] ${data.assunto || "Nova mensagem do site"}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Nova mensagem pelo formulário de contato</h2>
        <p><b>Nome:</b> ${data.nome}</p>
        <p><b>E-mail:</b> ${data.email}</p>
        <p><b>Assunto:</b> ${data.assunto || "—"}</p>
        <p><b>Mensagem:</b></p>
        <p style="white-space: pre-wrap; background:#F6F6F6; padding:16px; border-radius:8px;">${data.mensagem}</p>
      </div>
    `,
  });
}

function escaparHtml(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Os envios do contrato conferem o resultado: o Resend devolve { error } em vez de lançar,
// e quem chama precisa saber se o e-mail realmente saiu (o código de confirmação, por exemplo).
async function enviarEOuFalhar(args: Parameters<typeof resend.emails.send>[0]) {
  const { error } = await resend.emails.send(args);
  if (error) throw new Error(`Resend: ${error.message}`);
}

// Evento citado nos e-mails do contrato quando quem chama não informa o nome (contrato do Rio).
const EVENTO_CONTRATO_PADRAO = "Bienal do Livro Rio 2027";

export async function sendContratoCodigoEmail(to: string, nome: string, codigo: string, eventoNome: string = EVENTO_CONTRATO_PADRAO) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to,
    subject: `Seu código de confirmação: ${codigo}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Confirme seu e-mail</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Olá, ${escaparHtml(nome)}. Use o código abaixo para continuar a contratação da participação na ${escaparHtml(eventoNome)}.
          Ele vale por 15 minutos.
        </p>
        <p style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #002776; margin: 24px 0;">${codigo}</p>
        <p style="font-size: 13px; color: #666;">
          Se você não pediu este código, pode ignorar este e-mail.
        </p>
      </div>
    `,
  });
}

export type ContratoEmailInfo = {
  /** Nome do evento nos textos dos e-mails; sem ele vale o da Bienal do Rio. */
  eventoNome?: string;
  numeroTexto: string;
  nome: string;
  email: string;
  pacoteNome: string;
  formaPagamentoRotulo: string;
  valorCentavos: number;
};

export async function sendContratoAssinadoAvisoEmail(info: ContratoEmailInfo) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    subject: `Novo contrato assinado ${info.numeroTexto}, aguardando pagamento`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Novo contrato assinado</h2>
        <p><b>Contrato:</b> ${escaparHtml(info.numeroTexto)}</p>
        <p><b>Contratante:</b> ${escaparHtml(info.nome)} (${escaparHtml(info.email)})</p>
        <p><b>Pacote:</b> ${escaparHtml(info.pacoteNome)}</p>
        <p><b>Pagamento:</b> ${escaparHtml(info.formaPagamentoRotulo)}, ${brl(info.valorCentavos)}</p>
        <p style="font-size: 13px; color: #666;">O contrato está aguardando o pagamento. Você será avisado quando for confirmado.</p>
      </div>
    `,
  });
}

export async function sendContratoAguardandoPagamentoEmail(to: string, info: ContratoEmailInfo, acompanharUrl: string) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to,
    subject: `Seu contrato ${info.numeroTexto} foi assinado: falta o pagamento`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Contrato assinado</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Olá, ${escaparHtml(info.nome)}. Você assinou o contrato <b>${escaparHtml(info.numeroTexto)}</b> da ${escaparHtml(info.eventoNome ?? EVENTO_CONTRATO_PADRAO)},
          pacote ${escaparHtml(info.pacoteNome)}, no valor de ${brl(info.valorCentavos)} (${escaparHtml(info.formaPagamentoRotulo)}).
          Falta só o pagamento para garantir a sua participação e os horários escolhidos, que ficam reservados por 24 horas.
        </p>
        <p style="margin-top: 28px;">
          <a href="${acompanharUrl}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Ir para o pagamento
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 28px;">
          Guarde este e-mail: o link acima leva ao seu contrato e ao pagamento, mesmo se você fechar a página.
          Depois de pago, o contrato em PDF chega no seu e-mail.
        </p>
      </div>
    `,
  });
}

export async function sendContratoPagoEmail(
  to: string,
  info: ContratoEmailInfo,
  opcoes: { pdf: Buffer; agenda: string[]; paraContratada: boolean }
) {
  const agenda = opcoes.agenda.length
    ? `<p style="font-size: 15px; line-height: 1.6;"><b>Horários escolhidos:</b></p><ul style="font-size: 14px; line-height: 1.7;">${opcoes.agenda
        .map((l) => `<li>${escaparHtml(l)}</li>`)
        .join("")}</ul>`
    : "";
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to,
    subject: opcoes.paraContratada
      ? `Contrato ${info.numeroTexto} pago`
      : `Seu contrato ${info.numeroTexto} da ${info.eventoNome ?? EVENTO_CONTRATO_PADRAO}`,
    attachments: [{ filename: `Contrato ${info.numeroTexto.replace("/", "-")}.pdf`, content: opcoes.pdf }],
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">${opcoes.paraContratada ? "Contrato pago" : "Pagamento confirmado"}</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          ${
            opcoes.paraContratada
              ? `O contrato <b>${escaparHtml(info.numeroTexto)}</b> de ${escaparHtml(info.nome)} (${escaparHtml(info.email)}) foi pago.`
              : `Obrigado, ${escaparHtml(info.nome)}! Recebemos o pagamento do seu contrato <b>${escaparHtml(info.numeroTexto)}</b>, pacote ${escaparHtml(info.pacoteNome)}, no valor de ${brl(info.valorCentavos)}.`
          }
          O contrato assinado segue em PDF anexo a este e-mail.
        </p>
        ${agenda}
        <p style="font-size: 13px; color: #666; margin-top: 24px;">
          Para trocar algum horário, entre em contato com o Autores Independentes do Brasil em ${EMAIL_CONTATO}.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

/**
 * E-mail enviado ao leitor quando um e-book é liberado. No primeiro acesso traz o link para criar
 * a senha; depois, o endereço para entrar na estante.
 */
export async function sendLeitorAcessoEmail(to: string, info: { nome: string | null; livros: string[]; url: string; primeiroAcesso: boolean }) {
  const saudacao = info.nome ? `Olá, ${escaparHtml(info.nome.split(" ")[0])}!` : "Olá!";
  const varios = info.livros.length > 1;
  const livros = info.livros.map((l) => `<strong>${escaparHtml(l)}</strong>`).join(", ");
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: `${varios ? "Seus e-books estão liberados" : `Seu e-book "${info.livros[0]}" está liberado`} — Autores Independentes do Brasil`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">${saudacao} ${varios ? "Seus e-books estão liberados" : "Seu e-book está liberado"}</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Obrigado pela compra de ${livros}. Você pode ler ${varios ? "os livros direto" : "o livro direto"} na plataforma, em
          <strong>Minha estante</strong>, em até 2 aparelhos ao mesmo tempo.
        </p>
        ${
          info.primeiroAcesso
            ? `<p style="font-size: 15px; line-height: 1.6;">Para começar, crie a sua senha de acesso. O link vale por 7 dias.</p>`
            : `<p style="font-size: 15px; line-height: 1.6;">Entre com o seu e-mail e a sua senha.</p>`
        }
        <p style="margin-top: 32px;">
          <a href="${info.url}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            ${info.primeiroAcesso ? "Criar minha senha e ler" : "Ir para a minha estante"}
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Cada página do e-book leva o seu nome e e-mail como identificação. O acesso é pessoal e não pode ser compartilhado.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

/** E-mail com o link para o leitor criar ou refazer a senha (recuperação). */
export async function sendLeitorSenhaEmail(to: string, url: string) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Sua senha de leitor — Autores Independentes do Brasil",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Criar ou refazer a sua senha</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Recebemos um pedido para criar ou refazer a senha de acesso aos seus e-books no Autores Independentes do Brasil.
          Clique no botão abaixo para escolher a senha. Este link expira em 1 hora e só pode ser usado uma vez.
        </p>
        <p style="margin-top: 32px;">
          <a href="${url}"
             style="background:#009B3A;color:white;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:bold;">
            Escolher minha senha
          </a>
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">
          Se você não pediu isso, pode ignorar este e-mail com segurança: nada será alterado.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">
          Coletivo de escritores valorizando histórias, conectando pessoas.
        </p>
      </div>
    `,
  });
}

// ── Pedido de impressão de livro ("Imprimir meu livro") ─────────────────────────────────────────

export type PedidoImpressaoEmailInfo = {
  numeroTexto: string;
  autorNome: string;
  autorEmail: string;
  autorTelefone: string | null;
  /** Pares "rótulo → valor" das especificações, na ordem em que devem aparecer. */
  especificacoes: Array<[string, string]>;
  observacoes: string | null;
  capa: { nome: string; tamanho: string; url: string };
  miolo: { nome: string; tamanho: string; url: string };
  /** Pedido já pago pelo site: muda os títulos e o texto dos e-mails. */
  pago?: boolean;
};

function tabelaEspecificacoes(linhas: Array<[string, string]>): string {
  return `<table style="border-collapse: collapse; width: 100%; font-size: 14px;">${linhas
    .map(
      ([rotulo, valor]) =>
        `<tr><td style="padding: 6px 10px; border: 1px solid #E0E0E0; background: #F6F6F6; width: 40%;"><b>${escaparHtml(rotulo)}</b></td><td style="padding: 6px 10px; border: 1px solid #E0E0E0;">${escaparHtml(valor)}</td></tr>`
    )
    .join("")}</table>`;
}

/** Aviso à equipe (contato@) com as especificações e os links para baixar capa e miolo. */
export async function sendPedidoImpressaoEquipeEmail(info: PedidoImpressaoEmailInfo) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    replyTo: info.autorEmail,
    subject: `[Impressão] ${info.pago ? "Pedido PAGO" : "Pedido"} ${info.numeroTexto}: ${info.especificacoes[0]?.[1] ?? ""}`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Novo pedido de impressão ${info.pago ? "PAGO " : ""}${escaparHtml(info.numeroTexto)}</h2>
        <p><b>Autor(a):</b> ${escaparHtml(info.autorNome)} (${escaparHtml(info.autorEmail)}${info.autorTelefone ? `, ${escaparHtml(info.autorTelefone)}` : ""})</p>
        ${tabelaEspecificacoes(info.especificacoes)}
        ${info.observacoes ? `<p><b>Observações do autor:</b></p><p style="white-space: pre-wrap; background:#F6F6F6; padding:12px; border-radius:8px;">${escaparHtml(info.observacoes)}</p>` : ""}
        <h3 style="color: #002776; margin-top: 24px;">Arquivos</h3>
        <p><b>Capa:</b> <a href="${info.capa.url}">baixar PDF</a> (${escaparHtml(info.capa.nome)}, ${escaparHtml(info.capa.tamanho)})</p>
        <p><b>Miolo:</b> <a href="${info.miolo.url}">baixar PDF</a> (${escaparHtml(info.miolo.nome)}, ${escaparHtml(info.miolo.tamanho)})</p>
        <p style="font-size: 13px; color: #666;">Os links não pedem login e podem ser encaminhados à gráfica. Responder a este e-mail fala direto com o autor.</p>
      </div>
    `,
  });
}

/** Confirmação para o autor de que o pedido de impressão foi recebido. */
export async function sendPedidoImpressaoAutorEmail(to: string, info: Pick<PedidoImpressaoEmailInfo, "numeroTexto" | "autorNome" | "especificacoes" | "pago">) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: info.pago ? `Pagamento confirmado: pedido de impressão ${info.numeroTexto}` : `Recebemos o seu pedido de impressão ${info.numeroTexto}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Pedido de impressão recebido</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Olá, ${escaparHtml(info.autorNome)}. ${info.pago ? `Recebemos o pagamento do seu pedido <b>${escaparHtml(info.numeroTexto)}</b>, com os arquivos de capa e miolo. Nossa equipe vai conferir os arquivos e entrar em contato por este e-mail com a prova e os próximos passos.` : `Recebemos o seu pedido <b>${escaparHtml(info.numeroTexto)}</b> com os arquivos de capa e miolo. Nossa equipe vai conferir as informações e entrar em contato por este e-mail com o orçamento e os próximos passos.`}
        </p>
        ${tabelaEspecificacoes(info.especificacoes)}
        <p style="font-size: 13px; color: #666; margin-top: 16px;">Você acompanha a situação do pedido no painel, em "Imprimir meu livro".</p>
      </div>
    `,
  });
}

export type OrcamentoImpressaoEmailInfo = {
  nome: string;
  email: string;
  telefone: string;
  projeto: string;
  /** Pares "rótulo → valor" do que o autor já configurou na tela de impressão. */
  especificacoes: Array<[string, string]>;
  /** Valor estimado, calculado no servidor com a tabela da gráfica (sem frete). */
  preco?: ResultadoPreco;
};

/**
 * Bloco com o valor estimado do orçamento. A equipe vê também quando não há valor automático (e por quê);
 * o autor só recebe o bloco quando existe um valor para mostrar.
 */
function blocoPrecoEmail(preco: ResultadoPreco | undefined, paraEquipe: boolean): string {
  if (!preco) return "";
  const titulo = paraEquipe ? "Valor estimado pelo site (tabela da gráfica, sem frete)" : "Valor estimado";
  const cabecalho = `<h3 style="color: #002776; margin-top: 24px;">${titulo}</h3>`;
  if (!preco.ok) {
    return paraEquipe ? `${cabecalho}<p style="font-size: 14px;">Sem valor automático: ${escaparHtml(preco.mensagem)}</p>` : "";
  }
  const tabela = tabelaEspecificacoes([
    ["Total", formatarReais(preco.totalCentavos)],
    ["Por exemplar", formatarReais(preco.porExemplarCentavos)],
    ...preco.linhas.map((l): [string, string] => [l.rotulo, formatarReais(l.centavos)]),
  ]);
  const nota = paraEquipe
    ? `Faixa de tiragem: ${preco.faixa} exemplares. É uma estimativa do site: confirme o valor e calcule o frete antes de responder ao autor.`
    : "Valor estimado com a tabela da nossa gráfica parceira. O frete não está incluído, e o valor final é confirmado pela nossa equipe.";
  return `${cabecalho}${tabela}<p style="font-size: 13px; color: #666;">${nota}</p>`;
}

/** Pedido de orçamento de impressão (sem arquivos): aviso à equipe, que responde ao e-mail informado. */
export async function sendOrcamentoImpressaoEquipeEmail(info: OrcamentoImpressaoEmailInfo) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    replyTo: info.email,
    subject: `[Impressão] Pedido de orçamento: ${info.projeto}`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Pedido de orçamento de impressão</h2>
        ${tabelaEspecificacoes([
          ["Nome", info.nome],
          ["E-mail", info.email],
          ["Telefone", info.telefone],
          ["Projeto", info.projeto],
        ])}
        <h3 style="color: #002776; margin-top: 24px;">Configuração escolhida na tela</h3>
        ${tabelaEspecificacoes(info.especificacoes)}
        ${blocoPrecoEmail(info.preco, true)}
        <p style="font-size: 13px; color: #666; margin-top: 16px;">Nenhum arquivo foi enviado neste pedido. Responder a este e-mail fala direto com o autor.</p>
      </div>
    `,
  });
}

/** Dúvida enviada pelo formulário da página de impressão: vai para o comercial; responder a este e-mail fala direto com quem escreveu. */
export async function sendDuvidaImpressaoEmail(info: { nome: string; email: string; whatsapp: string; duvida: string }) {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: process.env.EMAIL_COMERCIAL || "comercial@autoresdobrasil.com.br",
    replyTo: info.email,
    subject: `[Impressão] Dúvida de ${info.nome}`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Dúvida sobre impressão de livros</h2>
        ${tabelaEspecificacoes([
          ["Nome", info.nome],
          ["E-mail", info.email],
          ["WhatsApp", info.whatsapp],
        ])}
        <h3 style="color: #002776; margin-top: 24px;">Dúvida</h3>
        <p style="font-size: 15px; line-height: 1.6; white-space: pre-wrap;">${esc(info.duvida)}</p>
        <p style="font-size: 13px; color: #666; margin-top: 16px;">Responder a este e-mail fala direto com quem escreveu.</p>
      </div>
    `,
  });
}

/** Confirmação para quem pediu o orçamento por e-mail. */
export async function sendOrcamentoImpressaoAutorEmail(to: string, info: Pick<OrcamentoImpressaoEmailInfo, "nome" | "projeto" | "especificacoes" | "preco">) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Recebemos o seu pedido de orçamento de impressão",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Pedido de orçamento recebido</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Olá, ${escaparHtml(info.nome)}. Recebemos o seu pedido de orçamento para <b>${escaparHtml(info.projeto)}</b>.
          Nossa equipe vai analisar e responder por este e-mail.
        </p>
        ${tabelaEspecificacoes(info.especificacoes)}
        ${blocoPrecoEmail(info.preco, false)}
      </div>
    `,
  });
}

export type PedidoKitEmailInfo = {
  numero: number;
  kitNome: string;
  resumo: string;
  valorCentavos: number;
  parcelas: number;
  nome: string;
  email: string;
  telefone: string;
  /** Link (com o código secreto do kit) para enviar o livro e confirmar a impressão. */
  impressaoUrl?: string;
};

function formaDoKit(info: Pick<PedidoKitEmailInfo, "valorCentavos" | "parcelas">): string {
  const brl = (c: number) => "R$ " + (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return info.parcelas > 1 ? `${info.parcelas}x de ${brl(info.valorCentavos / info.parcelas)} no cartão, sem juros (total ${brl(info.valorCentavos)})` : `À vista, ${brl(info.valorCentavos)}`;
}

/** Aviso à equipe (contato@) de que um kit da Bienal foi pago. */
export async function sendPedidoKitEquipeEmail(info: PedidoKitEmailInfo) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    replyTo: info.email,
    subject: `[Kit Bienal] Pagamento confirmado: ${info.kitNome} (pedido ${info.numero})`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Kit contratado e pago: ${escaparHtml(info.kitNome)}</h2>
        ${tabelaEspecificacoes([
          ["Pedido", String(info.numero)],
          ["Kit", info.resumo],
          ["Pagamento", formaDoKit(info)],
          ["Nome", info.nome],
          ["E-mail", info.email],
          ["Telefone", info.telefone],
        ])}
        <p style="font-size: 13px; color: #666;">Falta combinar com o cliente o envio dos arquivos do livro e o horário do lançamento. Responder a este e-mail fala direto com ele.</p>
      </div>
    `,
  });
}

/** Confirmação para quem pagou um kit da Bienal. */
export async function sendPedidoKitCompradorEmail(info: PedidoKitEmailInfo) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to: info.email,
    subject: `Recebemos o seu pagamento: ${info.kitNome} - Bienal do Livro Rio 2027`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Pagamento confirmado!</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Olá, ${escaparHtml(info.nome)}. Recebemos o pagamento do seu <b>${escaparHtml(info.kitNome)}</b> para a Bienal do Livro Rio 2027.
          O próximo passo é enviar o seu livro: a capa e o miolo em PDF. As características da impressão do seu kit já estão definidas, você só confirma.
        </p>
        ${
          info.impressaoUrl
            ? `<p style="text-align: center; margin: 24px 0;"><a href="${info.impressaoUrl}" style="background: #009B3A; color: white; padding: 14px 28px; font-weight: bold; border-radius: 6px; text-decoration: none; display: inline-block;">Enviar meu livro para impressão</a></p>
        <p style="font-size: 12px; color: #666;">Guarde este e-mail: o link é só seu e vale para um único envio. Se perder, peça outro na página Imprimir meu livro, em "Comprei um kit".</p>`
            : ""
        }
        <p style="font-size: 14px; line-height: 1.6;">Nossa equipe também vai entrar em contato por este e-mail e pelo telefone informado para combinar o seu lançamento.</p>
        ${tabelaEspecificacoes([
          ["Pedido", String(info.numero)],
          ["Kit", info.resumo],
          ["Pagamento", formaDoKit(info)],
        ])}
      </div>
    `,
  });
}

/** Reenvia ao comprador o(s) link(s) para enviar o livro de um kit da Bienal (pedido em "Comprei um kit"). */
export async function sendKitLinkImpressaoEmail(to: string, nome: string, kits: Array<{ kitNome: string; numero: number; url: string }>) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Seu link para enviar o livro do kit - Bienal do Livro Rio 2027",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Seu link para enviar o livro</h1>
        <p style="font-size: 15px; line-height: 1.6;">Olá, ${escaparHtml(nome)}. Você pediu o link para enviar o livro do seu kit. É só abrir, enviar a capa e o miolo em PDF e confirmar.</p>
        ${kits
          .map(
            (k) =>
              `<p style="text-align: center; margin: 18px 0;"><a href="${k.url}" style="background: #009B3A; color: white; padding: 14px 28px; font-weight: bold; border-radius: 6px; text-decoration: none; display: inline-block;">Enviar o livro do ${escaparHtml(k.kitNome)} (pedido ${k.numero})</a></p>`
          )
          .join("")}
        <p style="font-size: 12px; color: #666;">Cada link vale para um único envio. Se você não pediu este e-mail, pode ignorá-lo.</p>
      </div>
    `,
  });
}

export type InscricaoPremioEmailInfo = {
  destino: string;
  /** Segundo destinatário, cópia de segurança. */
  copia?: string;
  nome: string;
  nomeArtistico: string;
  telefone: string;
  email: string;
  titulo: string;
  categoria: string;
  /** Links de download (sem login) dos arquivos enviados. */
  arquivos: Array<{ rotulo: string; nomeOriginal: string; tamanho: string; url: string }>;
  /** Como a taxa foi paga. "pix" e "cartao": pago e confirmado pela plataforma (Asaas), sem comprovante a conferir. */
  pagamento?: { forma: "comprovante" } | { forma: "pix" | "cartao"; valor: string; confirmadoEm: string };
};

/** Inscrição no 1º Prêmio Literário Autores do Brasil – 2027: chega à organização com os links dos arquivos. */
export async function sendInscricaoPremioEquipeEmail(info: InscricaoPremioEmailInfo) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    // Cópia de segurança, com os mesmos dados e links.
    to: [...new Set([info.destino, info.copia].filter((e): e is string => !!e))],
    replyTo: info.email,
    subject: `[Prêmio Autores do Brasil 2027] Inscrição${info.pagamento && info.pagamento.forma !== "comprovante" ? " PAGA" : ""}: ${info.titulo} (${info.categoria})`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Nova inscrição no 1º Prêmio Autores do Brasil de Literatura 2027</h2>
        ${tabelaEspecificacoes([
          ["Nome completo", info.nome],
          ["Nome artístico", info.nomeArtistico],
          ["Telefone", info.telefone],
          ["E-mail", info.email],
          ["Título do livro", info.titulo],
          ["Categoria", info.categoria],
          [
            "Pagamento da taxa",
            info.pagamento && info.pagamento.forma !== "comprovante"
              ? `PAGO pela plataforma (${info.pagamento.forma === "pix" ? "Pix" : "cartão de crédito"}, ${info.pagamento.valor}), confirmado em ${info.pagamento.confirmadoEm}. Não há comprovante a conferir; 90% do valor pago é repassado ao Instituto por Pix.`
              : "Pix direto para o Instituto: conferir o comprovante enviado.",
          ],
        ])}
        <h3 style="color: #002776; margin-top: 24px;">Arquivos</h3>
        ${info.arquivos.map((a) => `<p><b>${escaparHtml(a.rotulo)}:</b> <a href="${a.url}">baixar</a> (${escaparHtml(a.nomeOriginal)}, ${escaparHtml(a.tamanho)})</p>`).join("")}
        <p style="font-size: 13px; color: #666;">Os links não pedem login, mas os arquivos são apagados do armazenamento 7 dias após o envio: baixe e guarde uma cópia. Os dados deste e-mail continuam registrados. Responder a este e-mail fala direto com o participante.</p>
      </div>
    `,
  });
}

/** Confirmação para o participante de que a inscrição foi recebida. */
export async function sendInscricaoPremioParticipanteEmail(
  to: string,
  info: { nome: string; titulo: string; categoria: string; pagamentoConfirmado?: boolean }
) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Recebemos a sua inscrição no 1º Prêmio Autores do Brasil de Literatura 2027",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Inscrição recebida</h1>
        <p style="font-size: 15px; line-height: 1.6;">
          Olá, ${escaparHtml(info.nome)}. Recebemos a inscrição do livro <b>${escaparHtml(info.titulo)}</b> na categoria <b>${escaparHtml(info.categoria)}</b>.
        </p>
        ${
          info.pagamentoConfirmado
            ? `<p style="font-size: 15px; line-height: 1.6;">O <b>pagamento da taxa de inscrição foi confirmado</b> pela plataforma.</p>
        <p style="font-size: 15px; line-height: 1.6;">Conforme o regulamento, a inscrição é efetivada depois da conferência dos arquivos. A organização entrará em contato se precisar de algum documento complementar.</p>
        <p style="font-size: 13px; line-height: 1.6; color: #666;">Precisa pedir estorno? Fale com a organização pelo WhatsApp ${PREMIO_WHATSAPP_ESTORNO}, para analisarmos e providenciarmos.</p>`
            : `<p style="font-size: 15px; line-height: 1.6;">
          Conforme o regulamento, a inscrição só é efetivada depois da conferência dos arquivos e da confirmação do pagamento.
          A organização entrará em contato se precisar de algum documento complementar.
        </p>`
        }
      </div>
    `,
  });
}

export type InscricaoPremioNacionalEmailInfo = {
  destino: string;
  copia?: string;
  numero: number;
  nome: string;
  nomeArtistico: string;
  email: string;
  telefone: string;
  cidade: string;
  uf: string;
  titulo: string;
  genero: string;
  sinopse: string;
  biografia: string;
  coautores: string | null;
  manuscrito: { nomeOriginal: string; tamanho: string; url: string; sha256: string | null; caracteres: number | null };
  /** Preenchido quando a contagem de caracteres precisa de conferência manual. */
  conferir: string | null;
  pagamento: { forma: "pix" | "cartao"; valor: string; confirmadoEm: string };
};

/** Inscrição no 1º Prêmio de Literatura Nacional Independente – 2027: chega à organização, já paga, com o link do manuscrito. */
export async function sendInscricaoPremioNacionalEquipeEmail(info: InscricaoPremioNacionalEmailInfo) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: [...new Set([info.destino, info.copia].filter((e): e is string => !!e))],
    replyTo: info.email,
    subject: `[Prêmio Nacional 2027] Inscrição PAGA nº ${info.numero}: ${info.titulo}${info.conferir ? " (CONFERIR)" : ""}`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Nova inscrição no 1º Prêmio de Literatura Nacional Independente (Edital nº 01/2027)</h2>
        ${
          info.conferir
            ? `<p style="background: #FFF4E5; border-left: 4px solid #E69500; padding: 10px 14px; font-size: 14px;"><b>Conferir à mão:</b> ${escaparHtml(info.conferir)}</p>`
            : ""
        }
        ${tabelaEspecificacoes([
          ["Inscrição nº", String(info.numero)],
          ["Nome completo", info.nome],
          ["Nome artístico", info.nomeArtistico],
          ["E-mail", info.email],
          ["Telefone/WhatsApp", info.telefone],
          ["Cidade/UF", `${info.cidade}/${info.uf}`],
          ["Título da obra", info.titulo],
          ["Gênero", info.genero],
          ["Coautoria", info.coautores ? `Sim: ${info.coautores}` : "Não"],
          ["Caracteres (com espaços)", info.manuscrito.caracteres != null ? info.manuscrito.caracteres.toLocaleString("pt-BR") : "não foi possível contar"],
          ["Pagamento da taxa", `PAGO pela plataforma (${info.pagamento.forma === "pix" ? "Pix" : "cartão de crédito"}, ${info.pagamento.valor}), confirmado em ${info.pagamento.confirmadoEm}. 90% do valor pago é repassado ao Instituto por Pix.`],
        ])}
        <h3 style="color: #002776; margin-top: 24px;">Manuscrito</h3>
        <p><b>Baixar:</b> <a href="${info.manuscrito.url}">${escaparHtml(info.manuscrito.nomeOriginal)}</a> (${escaparHtml(info.manuscrito.tamanho)})</p>
        ${info.manuscrito.sha256 ? `<p style="font-size: 12px; color: #666;">SHA-256 do arquivo recebido: ${escaparHtml(info.manuscrito.sha256)}</p>` : ""}
        <h3 style="color: #002776; margin-top: 24px;">Sinopse</h3>
        <p style="font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${escaparHtml(info.sinopse)}</p>
        <h3 style="color: #002776; margin-top: 24px;">Apresentação biográfica</h3>
        <p style="font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${escaparHtml(info.biografia)}</p>
        <p style="font-size: 13px; color: #666;">O link do manuscrito não pede login e vale por ${PREMIO_NACIONAL_LINK_DIAS} dias; o arquivo fica guardado até o fim do prazo de recursos e o painel admin gera links novos. As declarações de autoria, ineditismo e aceite do regulamento ficam registradas com data e IP. Responder a este e-mail fala direto com o participante.</p>
      </div>
    `,
  });
}

/** Confirmação para o participante do Prêmio Nacional: inscrição recebida e paga. */
export async function sendInscricaoPremioNacionalParticipanteEmail(to: string, info: { nome: string; titulo: string; numero: number }) {
  await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject: "Recebemos a sua inscrição no 1º Prêmio de Literatura Nacional Independente",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #262626;">
        <h1 style="color: #002776; font-size: 22px;">Inscrição recebida</h1>
        <p style="font-size: 15px; line-height: 1.6;">Olá, ${escaparHtml(info.nome)}. Recebemos a inscrição nº <b>${info.numero}</b> da obra <b>${escaparHtml(info.titulo)}</b> no 1º Prêmio de Literatura Nacional Independente, e o <b>pagamento da taxa foi confirmado</b> pela plataforma.</p>
        <p style="font-size: 15px; line-height: 1.6;">O manuscrito segue para a comissão julgadora. O resultado final está previsto para 07/04/2027 e será divulgado pelos canais oficiais do Autores Independentes do Brasil. A organização entrará em contato se precisar de algum documento ou esclarecimento.</p>
        <p style="font-size: 13px; line-height: 1.6; color: #666;">Precisa pedir estorno ou tirar uma dúvida? Fale com a organização pelo WhatsApp ${PREMIO_NACIONAL_WHATSAPP}.</p>
      </div>
    `,
  });
}

/** Aviso ao admin: um colaborador enviou um artigo (fica pendente até o admin aprovar). */
export async function sendArtigoColaboradorAvisoEmail(info: { titulo: string; nome: string; email: string }) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    replyTo: info.email,
    subject: `Novo artigo de colaborador para aprovar: ${info.titulo}`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">Novo artigo para aprovar</h2>
        <p><b>Título:</b> ${escaparHtml(info.titulo)}</p>
        <p><b>Colaborador(a):</b> ${escaparHtml(info.nome)} (${escaparHtml(info.email)})</p>
        <p style="font-size: 13px; color: #666;">O artigo ainda não está no blog. Para ler, ajustar e publicar, entre no painel admin, na aba Blog, em &quot;Artigos de colaboradores aguardando aprovação&quot;. Responder a este e-mail fala direto com o colaborador.</p>
      </div>
    `,
  });
}

/** Aviso interno para a equipe (EMAIL_CONTATO): algo que precisa de atenção no painel admin. */
export async function sendAvisoAdminEmail(titulo: string, detalhe: string) {
  await enviarEOuFalhar({
    from: EMAIL_FROM,
    to: EMAIL_CONTATO,
    subject: `[Aviso] ${titulo}`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #262626;">
        <h2 style="color: #002776;">${escaparHtml(titulo)}</h2>
        <p style="white-space: pre-wrap; background:#F6F6F6; padding:12px; border-radius:8px;">${escaparHtml(detalhe)}</p>
        <p style="font-size: 13px; color: #666;">Este aviso também fica na aba "Avisos" do painel admin: <a href="${SITE_URL}/admin">${SITE_URL}/admin</a></p>
      </div>
    `,
  });
}

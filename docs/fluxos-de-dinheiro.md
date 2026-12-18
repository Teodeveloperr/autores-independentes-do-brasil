# Fluxos de dinheiro

Todo pagamento passa pela **Asaas**. O sistema nunca guarda dados de cartão. Valores em **centavos inteiros**.
Este é o documento mais importante para quem mexe em preço, comissão ou repasse: erros aqui são financeiros.

## Conceitos que explicam quase tudo

- **Confirmado x disponível.** A Asaas manda dois eventos por pagamento: `PAYMENT_CONFIRMED` (o pagamento foi aprovado)
  e `PAYMENT_RECEIVED` (o saldo ficou **disponível** para movimentar). No **Pix** os dois chegam quase juntos. No
  **cartão**, o `RECEIVED` só chega cerca de **32 dias depois (D+32)**. O sistema marca `disponivelEm` só no `RECEIVED`.
- **Nenhum repasse sai antes de `disponivelEm`** (`lib/repasse.ts` consulta a Asaas e exige status `RECEIVED`).
  Se ainda não puder, não é erro: o cron tenta de novo no dia seguinte.
- **Valor líquido.** Depois da confirmação, o sistema guarda `valorLiquidoCentavos` (valor menos a tarifa da Asaas).
  A comissão do plano e o repasse usam o líquido real, não o bruto.
- **Webhook.** Quase tudo que muda de estado depois do pagamento vem de `/api/webhooks/asaas`. O webhook é
  **idempotente**: eventos repetidos não duplicam pedido, acesso nem repasse.
- **Estado do repasse** (`repasseStatus`): `pendente` → `transferido`, ou `erro` (com a mensagem em `repasseErro`).

## 1. Compra de livro físico

```
Carrinho (1 autor por vez) ─► checkout (criarPedido) ─► cobrança na Asaas (o comprador escolhe Pix ou cartão
na página da fatura) ─► pedido "Aguardando pagamento"
        │
        ▼ webhook PAYMENT_CONFIRMED/RECEIVED
   pedido "Pago" · e-mail ao comprador e ao autor (com endereço) · dinheiro fica na conta da Asaas
        │
        ▼ autor marca "Enviado" (painel) e INFORMA O CÓDIGO DE RASTREIO (obrigatório)
   e-mail ao comprador com o código de rastreio e o link "recebi meu livro"
        │
        ├─ comprador confirma ──► pedido "Entregue" ──► REPASSE ao autor
        └─ ninguém confirma em 7 dias ──► o cron libera o repasse sozinho ──► "Entregue"
```

- **Frete**: R$ 12,00 pelo 1º livro de cada autor + R$ 6,00 por livro adicional do mesmo autor (Correios, Registro
  Módico). Calculado no servidor (`calcularFreteCarrinho`). O comprador paga o frete junto; o frete é repassado ao autor.
- **Quem pode vender**: só autores com plano Essencial, Premium ou Premium+ e conta `ativo` (`podeVenderLivros`).
- **Repasse ao autor** = `venda líquida × (1 − comissão)` + `frete líquido`.
  Comissão da plataforma: **Essencial 25%**, **Premium e Premium+ 10%**. O frete não paga comissão.
  A tarifa da Asaas é dividida proporcionalmente entre o livro e o frete (`valorRepasseCentavosLiquido`).
- **Requisitos para repassar**: o autor ter **chave Pix** cadastrada e a cobrança estar `RECEIVED`. Sem chave, o pedido
  fica com `repasseStatus = erro` ("Autor sem chave Pix cadastrada") até o autor cadastrar; o cron tenta de novo.
- **Lembrete**: se o autor não marcar "Enviado", o comprador recebe, em até 3 dias da compra, um pedido de confirmação (sem
  código de rastreio, porque o autor ainda não enviou). Se o autor marcar "Enviado" **depois** desse lembrete, o link de confirmação
  que o comprador já tem continua valendo e sai só um aviso de envio com o código de rastreio (sem gerar outro link).
- **Código de rastreio** (`Order.codigoRastreio`, regras em `lib/rastreio.ts`): obrigatório ao marcar "Enviado" (ação
  `marcarPedidoEnviado`, `app/painel/actions.ts`); aceita o formato dos Correios (AA123456789BR) ou outro código de 6 a 30
  caracteres. Aparece no painel do autor e no admin. Não dá para marcar "Enviado" com pagamento ainda não confirmado.
- **Pedido abandonado**: "Aguardando pagamento" há mais de 3 dias → o cron cancela a cobrança na Asaas e marca "Cancelado"
  (só se a Asaas confirmar que ainda não foi paga; se já foi, não mexe).

## 2. Compra de e-book

Igual ao físico, com estas diferenças (detalhes em [ebooks.md](ebooks.md)):

- **Sem frete e sem endereço.** Um carrinho pode misturar e-book e livro físico do mesmo autor.
- **Acesso imediato.** Quando o pagamento confirma, o pedido vira "Entregue", o **acesso é liberado** e o leitor recebe
  **um e-mail** com os títulos (e o link para criar a senha, no primeiro acesso).
- **Repasse sem esperar entrega**: sai quando a Asaas libera o saldo. Pix: na hora. Cartão: D+32 (o cron repete
  diariamente `repassarEbooksDisponiveis`). A comissão é a mesma do físico.
- **O autor não pode mudar o status** de pedido de e-book (é automático).

## 3. Estorno e chargeback

Eventos `PAYMENT_REFUNDED` e `PAYMENT_CHARGEBACK_REQUESTED` (precisam estar **marcados no webhook da Asaas**):

- os pedidos da cobrança viram **"Cancelado"**;
- o **acesso aos e-books é revogado** (motivo gravado em `AcessoEbook`);
- se o repasse ao autor **já tinha saído**, o pedido recebe um aviso em `repasseErro` e uma linha de erro no log
  (`console.error`). O sistema **não** desconta nada sozinho: a devolução do valor é **solicitada ao autor**
  (decisão de negócio). Quem opera deve conferir a Receita e falar com o autor.

## 4. Assinaturas de plano (autores)

| Plano | Mensal | Semestral | Anual |
|---|---|---|---|
| Essencial | R$ 29,90 | R$ 161,46 (6 meses com 10% de desconto) | R$ 19,90/mês = R$ 238,80 |
| Premium | R$ 49,90 | R$ 269,46 (6 meses com 10% de desconto) | R$ 39,90/mês = R$ 478,80 |
| Premium+ | só anual | — | **R$ 900,00** |

Formas de pagar (`lib/assinatura.ts`, `app/assinatura/actions.ts`, `app/cadastro/actions.ts`):

| Forma | Como funciona | Renova sozinha? |
|---|---|---|
| **Pix** | **Pix Automático**: o autor autoriza uma vez no app do banco e a Asaas debita a cada ciclo | sim |
| **Cartão à vista** | assinatura recorrente da Asaas (checkout hospedado) | sim |
| **Parcelado no cartão** | cobrança parcelada única (até 6 parcelas no semestral, até 12 no anual; não existe no mensal) | **não**: o plano vale até `planoParceladoAte`; lembrete 15 dias antes; vencido volta ao Iniciante |

- **Cadastro novo pago**: os dados ficam em `PendingSignup` e a conta **só é criada quando o webhook confirmar o pagamento**.
  Se a pessoa desistir, nada fica pendurado (o cron apaga em 3 dias e cancela a autorização na Asaas).
- **Upgrade de quem já tem conta**: `planoPendente` guarda o plano novo até o pagamento confirmar.
- **Atraso** (`PAYMENT_OVERDUE`) de assinatura recorrente: o plano cai para **Iniciante** (o plano antigo fica em
  `planoPendente` para voltar se pagar). Parcela atrasada de compra **parcelada** não derruba o plano.
- **Autorização do Pix Automático encerrada** (expirada, recusada, cancelada): plano volta ao Iniciante.
- **Concessão manual pelo admin**: plano com prazo (semestral ou anual) e sem cobrança; o cron o devolve ao Iniciante no vencimento.
- Cada pagamento recebido vira uma linha em `SubscriptionPayment` (base da tela de Receita do admin).

### Oferta Black Friday (Premium+)

**Oferta ENCERRADA em 03/12/2026** (`PREMIUM_PLUS_DESCONTO_PERCENTUAL = 0`; o Premium+ voltou a R$ 900,00). Enquanto esteve ativa,
`PREMIUM_PLUS_DESCONTO_PERCENTUAL` (10) dava desconto no Premium+ pago por **Pix** ou **cartão à vista**:
**R$ 810,00** em vez de R$ 900,00. O **parcelado não tem desconto**. O desconto vale enquanto a assinatura recorrente
estiver ativa (a renovação continua em R$ 810,00 para quem contratou com a oferta).

- O preço é calculado **no servidor**, por forma de pagamento: `valorPlanoPorMetodoCentavos`.
- **Para encerrar a oferta**: `PREMIUM_PLUS_DESCONTO_PERCENTUAL = 0` em `lib/plans.ts` e deploy. Selos, preço riscado e
  banner somem juntos. Quem já assinou com desconto não é alterado.

## 5. Premium+ e o parceiro

De cada pagamento do Premium+, **46,8% vão para o parceiro** por Pix e o restante fica com a plataforma
(`lib/repasseParceiro.ts`, cron diário):

| Pagamento | Parceiro | Plataforma (antes da tarifa) |
|---|---|---|
| R$ 900,00 (anual, sem desconto) | R$ 421,20 | R$ 478,80 |
| R$ 810,00 (oferta, Pix ou cartão à vista) | R$ 379,08 | R$ 430,92 |
| parcela de R$ 75,00 (12x de R$ 900) | R$ 35,10 | R$ 39,90 |

- A fatia é **proporcional ao valor pago** (`valorParceiroPremiumPlusCentavos`), vale **para cada parcela** e para
  cada renovação. Soma das 12 parcelas de R$ 75,00 = R$ 421,20.
- **Teto de segurança**: o repasse nunca passa de 46,8% do que foi pago naquele pagamento, mesmo que o valor gravado
  seja maior. (Pagamentos antigos do parcelado foram gravados com R$ 421,20 **por parcela**; o teto impede o excesso e
  os registros foram corrigidos em 27/10/2026.)
- **Chave Pix do parceiro**: cadastrada pelo admin em **Admin → Configurações**. Sem ela, nenhum repasse sai: o
  pagamento fica `erro` ("Chave Pix do parceiro não configurada") e é retentado depois que a chave for salva.
- **Quando sai**: só depois que `disponivelEm` estiver preenchido (as parcelas do cartão liberam mais ou menos a cada 30 dias).
- A janela **Admin → Receita → "Parceiro do Premium+"** mostra o que já foi repassado, o que está liberado a repassar e o que
  aguarda a Asaas.

> **Limitação conhecida**: o card "Assinaturas líquidas" da Receita soma o Premium+ **inteiro** como receita da plataforma,
> inclusive a parte do parceiro. Para o resultado real da plataforma, use a janela do parceiro.

## 6. Contrato da Bienal

O contrato online (`/contrato-bienal`, `lib/contrato/`) gera uma cobrança na Asaas (`criarCobrancaContrato`). No
pagamento, `marcarContratoPago` marca o contrato como pago. É um fluxo separado: **atraso nesse pagamento não afeta o plano do autor**.

### Contrato da Bienal de Sergipe: repasse 90/10

O contrato de Sergipe (`/contrato-bienal-sergipe`, `lib/contratoSergipe/`) funciona como o do Rio, mas **90% de cada pagamento
recebido vai por Pix para o Instituto Palavra que Liberta e 10% fica com a plataforma** (`lib/contratoSergipe/repasse.ts`).
O webhook grava cada pagamento (à vista ou cada parcela do cartão em 2x) em `ContratoSergipePagamento`, com a fatia de 90%.
O repasse sai quando o saldo fica disponível na Asaas: no Pix, na hora (PAYMENT_RECEIVED); no cartão, pelo cron diário
(cerca de 32 dias por parcela). Falhou? Fica "erro" e o cron tenta de novo; estorno antes do repasse cancela, depois dele só avisa.
A chave é `institutopalavraqueliberta@gmail.com` (EMAIL), em `SERGIPE_PIX_PARCEIRO`; as variáveis `SERGIPE_PIX_CHAVE` /
`SERGIPE_PIX_TIPO` permitem trocá-la. O percentual é `SERGIPE_PERCENTUAL_PARCEIRO` em `lib/contratoSergipe/config.ts`.

O contrato de Pernambuco (`/contrato-bienal-pernambuco`, `lib/contratoPernambuco/`) segue o mesmo repasse 90/10 de Sergipe (tabela `ContratoPernambucoPagamento`, cron e webhook).

O contrato do Ceará (`/contrato-bienal-ceara`, `lib/contratoCeara/`) tem o mesmo repasse 90/10 (tabela `ContratoCearaPagamento`, cron e webhook).

## 6.1. Taxa de inscrição do prêmio literário

A taxa do **1º Prêmio Autores do Brasil de Literatura 2027** (R$ 187,00 por categoria, `PREMIO_VALOR_CENTAVOS` em
`lib/premio.ts`) é paga **só pela plataforma**, por **Pix** ou **cartão de crédito à vista** (`/premio`, `app/premio/actions.ts`,
`lib/premioPagamento.ts`). O antigo "Pix por fora com comprovante" foi retirado em 03/12/2026: as 17 inscrições antigas continuam
com `formaPagamento = "comprovante"` (a organização conferiu o comprovante) e aparecem no admin como "antigo".

```
Ficha + arquivos + CPF ─► inscrição "aguardando" + cobrança PIX ou CREDIT_CARD na Asaas ─► página de pagamento da Asaas
        │
        ▼ webhook PAYMENT_CONFIRMED/RECEIVED (identificado por asaasPaymentId)
   inscrição "pago" · e-mail à organização ("PAGA", sem comprovante a conferir) e à pessoa
        │
        ▼ Pix: na hora, no próprio webhook PAYMENT_RECEIVED (se falhar, o cron diário tenta de novo)
        ▼ cartão: cron diário, quando a Asaas libera o saldo (cerca de 32 dias, evento RECEIVED = disponivelEm)
   REPASSE por Pix ao Instituto de 90% do valor PAGO (R$ 168,30 de R$ 187,00) · 10% (R$ 18,70) ficam com a plataforma
```

- **Regra 90/10** (regulamento 4.4.1): `PREMIO_REPASSE_PERCENTUAL = 90` e `repasseInstitutoCentavos()` em `lib/premio.ts`. A base é o
  valor **pago** (fixo, R$ 168,30), não o líquido: a tarifa da Asaas (cobrança e a transferência Pix do repasse) sai da parte da
  plataforma. Vale para Pix e cartão. Teto de segurança: o repasse nunca passa de 90% da taxa nem do líquido já conhecido.
- **Inscrições criadas antes de 03/12/2026** (`PREMIO_REPASSE_90_10_DESDE` em `lib/premio.ts`, decisão do usuário): seguem a regra
  antiga, com 100% do valor líquido ao Instituto, mesmo se o repasse ainda estiver pendente. O 90/10 vale só para as novas.
- A chave do Instituto é a do regulamento (`PREMIO_PIX_INSTITUTO`), ou a das variáveis `PREMIO_PIX_CHAVE` / `PREMIO_PIX_TIPO`.
- A Asaas pede o CPF de quem paga (Pix e cartão); o site **não guarda** o CPF.
- **Pix**: a cobrança vence em 24 h; o QR Code e o "copia e cola" estão na página da Asaas (`asaasInvoiceUrl`), e ao pagar a pessoa
  volta para `/premio/obrigado`.
- **Desistência**: inscrição "aguardando" (Pix ou cartão) há mais de 3 dias → o cron cancela a cobrança na Asaas (só se ela confirmar
  que não foi paga) e marca "cancelado".
- **Estorno/chargeback** (`PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`): a inscrição vira "estornado"; repasse que ainda não
  saiu é cancelado; se já saiu, fica um aviso em `repasseErro` para cobrar do Instituto. **O pedido de estorno é feito pelo
  WhatsApp (79) 99182-1546** (`PREMIO_WHATSAPP_ESTORNO`); quem opera o estorno é o admin, pelo painel da Asaas.
- **Arquivos**: apagados do armazenamento 7 dias depois da **confirmação do pagamento**; aguardando pagamento só perde os arquivos
  em 14 dias. Os dados da inscrição ficam no banco.
- No admin (**Prêmio literário**) cada inscrição mostra a forma, o pagamento e o estado do repasse; o contador conta só as efetivas
  (pagas pela plataforma, mais as antigas com comprovante).

## 6.2. Taxa de inscrição do Prêmio de Literatura Nacional Independente

Prêmio **separado** do 6.1, com formulário próprio em `/premio-nacional` (Edital nº 01/2027). A taxa é de **R$ 99,00 por manuscrito**
(`PREMIO_NACIONAL_VALOR_CENTAVOS` em `lib/premioNacional.ts`), paga só pela plataforma (Pix ou cartão à vista, Asaas), com o mesmo desenho
do 6.1: inscrição "aguardando" → webhook → "pago" (e-mail à organização com o link do manuscrito e à pessoa) → repasse de **90%** do valor
pago (R$ 89,10) por Pix ao Instituto (mesma chave e variáveis `PREMIO_PIX_CHAVE` / `PREMIO_PIX_TIPO`) e 10% (R$ 9,90) para a plataforma.
Código: `app/premio-nacional/actions.ts`, `lib/premioNacionalPagamento.ts`, tabela `InscricaoPremioNacional` (todas as inscrições já nascem na regra 90/10).

- **Prazo**: abre 14/12/2026 e encerra 23/03/2027 às 23h59 (Brasília), conferido no servidor em cada envio (`situacaoInscricoesPremioNacional`).
- **Extensão do manuscrito** (120 mil a 600 mil caracteres, **com espaços**): contada no servidor ANTES do pagamento (DOCX exato; PDF aproximado,
  com 5% de margem). Fora do limite = **recusa** (`PREMIO_NACIONAL_FORA_DO_LIMITE`, trocável para "conferir"). Sem como contar (PDF sem
  texto, arquivo ilegível, leitura demorou mais de 25 s) = a inscrição segue marcada **"Conferir"** no admin e no e-mail.
- **Manuscrito**: vai por e-mail à organização (link assinado de 90 dias, `PREMIO_NACIONAL_EMAIL_DESTINO` / `PREMIO_NACIONAL_EMAIL_COPIA`),
  fica no armazenamento privado (`premio-nacional/<pasta>/`) até **31/07/2027** (`PREMIO_NACIONAL_ARQUIVOS_ATE`) e o admin gera links novos.
  Guardamos o SHA-256 do arquivo e as declarações aceitas (com data, IP e versão do texto, campo `aceites`).
- **Desistência, estorno e chargeback**: iguais ao 6.1 (cron cancela cobrança "aguardando" após 3 dias; estorno marca "estornado" e cancela o repasse pendente).
- No admin: aba **Prêmio Nacional 2027**.

## 7. Eventos da Asaas que o sistema trata

Todos precisam estar **marcados no webhook** (Asaas → Integrações → Webhooks):

| Evento | Efeito |
|---|---|
| `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED` | ativa pedido/plano/acesso, registra pagamento, marca disponibilidade, dispara repasses |
| `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED` | cancela pedido e revoga e-book (ver seção 3) |
| `PAYMENT_OVERDUE` | atraso de assinatura recorrente → plano Iniciante |
| `PAYMENT_CREATED` | avisa o autor por e-mail de nova cobrança da assinatura |
| `SUBSCRIPTION_CREATED` | vincula a assinatura ao autor ou cadastro pendente |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED` | ativa o plano de quem autorizou o Pix Automático |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_EXPIRED / REFUSED / CANCELLED` | plano volta ao Iniciante |

O webhook responde 200 para eventos que não conhece, para a Asaas não ficar reenviando.

## Se algo no dinheiro parecer errado

1. Não altere o banco no impulso. Primeiro **entenda**: veja o pedido ou pagamento (`Order`, `SubscriptionPayment`) e o
   evento correspondente na Asaas.
2. Correção em produção exige **simulação antes** e autorização: ver [operacao.md](operacao.md#corrigindo-dados-em-produção).
